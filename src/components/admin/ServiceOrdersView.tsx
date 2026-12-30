import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import {
  ServiceOrder,
  ServiceOrderEntryType,
  ServiceOrderPaymentStatus,
  ServiceOrderPaymentRecord,
  ServiceOrderPaymentConcept,
  WorkshopServiceType,
  WorkshopServicePreset,
  ServiceOrderStatus,
  Motorcycle,
  SaleItem,
  ServiceItem,
  ExternalServicePaymentReceiverType,
  EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS,
  formatExternalServicePaymentReceiver,
  Customer,
  FuelLevel,
  Product,
  productTracksInventory,
  DEFAULT_PRODUCTION_TIME_LABEL,
  Technician,
  PaymentMethod,
  PagoMovilAccountOption,
  PaymentCurrencyMode,
  getServiceOrderPaymentSummary,
  isSeatUpholsteryOrder,
  isSeatCoverOrder,
  isSeatCoverSaleItem,
  buildSeatCoverFabricationLabor,
  normalizeMotorcyclePlate,
  isRealMotorcyclePlate,
} from '../../types';
import {
  formatUSD,
  formatBs,
  buildServiceStatusWhatsAppMessage,
  buildTechnicianAssignedOrderWhatsAppMessage,
  hasValidWhatsAppPhone,
} from '../../utils/whatsapp';
import { downloadServiceOrderPDF } from '../../utils/pdfInvoice';
import { productHasVariants } from '../../utils/productVariants';
import { uploadImageToGoogleDrive } from '../../services/storageService';
import { GoogleDriveConnectCard } from './GoogleDriveConnectCard';
import {
  WorkshopMotorcyclesPanel,
  MotorcycleHistoryModal,
  buildUnifiedMotorcycleRecords,
  UnifiedMotorcycleRecord,
} from './WorkshopMotorcyclesPanel';
import { SeatCoverOrdersPanel } from './SeatCoverOrdersPanel';
import { SeatCoverCostingPanel } from './SeatCoverCostingPanel';
import {
  SeatCoverLaborSection,
  SeatCoverLaborSummaryBadge,
  SeatCoverLaborDraft,
  EMPTY_SEAT_COVER_LABOR_DRAFT,
  createSeatCoverLaborDraft,
} from './SeatCoverLaborSection';
import {
  normalizeImageUrl,
  isGoogleDriveUrl,
  isGoogleDriveFolderUrl,
  extractFirstHttpUrl,
  getDisplayImageUrl,
  getGoogleDriveFallbackCandidates,
  getProductImages,
  isExternalHttpUrl,
  isPresetFallbackImageUrl,
  isStaleViteAssetUrl,
  resolveSaleItemImageUrl,
} from '../../utils/imageUrl';
import {
  Wrench,
  Plus,
  Search,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  Fuel,
  Gauge,
  Calendar,
  X,
  User,
  UserPlus,
  Users,
  MapPin,
  Scissors,
  Phone,
  FileText,
  FileDown,
  Boxes,
  TrendingUp,
  Trash2,
  Edit3,
  Save,
  PlusCircle,
  Check,
  Sparkles,
  Percent,
  Tag,
  ChevronDown,
  Camera,
  Image as ImageIcon,
  Upload,
  Eye,
  Loader2,
  DollarSign,
  Wallet,
  CreditCard,
  Link2,
  Zap,
  Bike,
  History,
  Package,
  ShieldCheck,
  Layers,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { TechnicianDirectCollectionForm } from './TechnicianDirectCollectionForm';
import {
  deriveDirectCollectionStatus,
  getDebtStatusLabel,
  getPaymentConceptLabel,
} from '../../utils/technicianDirectCollection';

const SERVICE_PAYMENT_METHODS: PaymentMethod[] = [
  'Pago Móvil',
  'Efectivo Bs',
  'Dólares Efectivo (USD)',
  'Transferencia Bancaria Bs',
  'Punto de Venta (Bs)',
  'Binance Pay (USDT)',
];

const isBsPaymentMethod = (method: PaymentMethod): boolean =>
  method === 'Pago Móvil' ||
  method === 'Efectivo Bs' ||
  method === 'Transferencia Bancaria Bs' ||
  method === 'Punto de Venta (Bs)';

const normalizeText = (value?: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const normalizeDoc = (value?: string): string =>
  (value || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

const normalizePhoneDigits = (value?: string): string =>
  (value || '').replace(/\D/g, '');

const FUEL_LEVEL_OPTIONS: { value: FuelLevel; label: string }[] = [
  { value: 'Vacío', label: 'Tanque Vacío' },
  { value: '1/8', label: '1/8 Tanque' },
  { value: '1/4', label: '1/4 Tanque' },
  { value: '1/2', label: '1/2 Tanque' },
  { value: '3/4', label: '3/4 Tanque' },
  { value: 'Lleno', label: 'Tanque Lleno' },
];

export interface ServiceCustomerValue {
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerDocument: string;
  customerCity: string;
  customerAddress: string;
}

interface ServiceCustomerSelectorProps {
  customers: Customer[];
  mode: 'existing' | 'new';
  onModeChange: (mode: 'existing' | 'new') => void;
  value: ServiceCustomerValue;
  onChange: (next: ServiceCustomerValue) => void;
  defaultCity?: string;
  phoneRequired?: boolean;
}

const ServiceCustomerSelector: React.FC<ServiceCustomerSelectorProps> = ({
  customers,
  mode,
  onModeChange,
  value,
  onChange,
  defaultCity,
  phoneRequired = true,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedCustomer = useMemo(
    () => (value.customerId ? customers.find((c) => c.id === value.customerId) : undefined),
    [customers, value.customerId]
  );

  const filteredCustomers = useMemo(() => {
    const qText = normalizeText(searchQuery);
    const qDoc = normalizeDoc(searchQuery);
    const qDigits = normalizePhoneDigits(searchQuery);

    const validCustomers = customers.filter(
      (c) => normalizeText(c.name) !== 'cliente mostrador'
    );

    if (!qText && !qDoc && !qDigits) {
      return [...validCustomers]
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
        .slice(0, 40);
    }

    const scored = validCustomers
      .map((c) => {
        const cName = normalizeText(c.name);
        const cDoc = normalizeDoc(c.documentId);
        const cPhone = normalizePhoneDigits(c.phone);

        let score = 0;
        if (qDoc && cDoc) {
          if (cDoc === qDoc) score += 120;
          else if (cDoc.startsWith(qDoc)) score += 90;
          else if (cDoc.includes(qDoc)) score += 65;
        }
        if (qDigits && cPhone) {
          if (cPhone === qDigits) score += 110;
          else if (cPhone.startsWith(qDigits)) score += 80;
          else if (cPhone.includes(qDigits)) score += 55;
        }
        if (qText) {
          if (cName === qText) score += 115;
          else if (cName.startsWith(qText)) score += 85;
          else {
            const tokens = qText.split(/\s+/).filter(Boolean);
            if (tokens.length > 0 && tokens.every((t) => cName.includes(t))) {
              score += 60;
            } else if (cName.includes(qText)) {
              score += 50;
            }
          }
        }
        return { customer: c, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.customer.name.localeCompare(b.customer.name, 'es'));

    return scored.slice(0, 40).map((entry) => entry.customer);
  }, [customers, searchQuery]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [searchQuery, isDropdownOpen]);

  // Duplicate check when typing in "new" mode
  const duplicateMatchInNewMode = useMemo(() => {
    if (mode !== 'new') return undefined;
    const normDoc = normalizeDoc(value.customerDocument);
    const normPhone = normalizePhoneDigits(value.customerPhone);
    if (!normDoc && normPhone.length < 7) return undefined;
    return customers.find((c) => {
      if (normalizeText(c.name) === 'cliente mostrador') return false;
      const cDoc = normalizeDoc(c.documentId);
      const cPhone = normalizePhoneDigits(c.phone);
      if (normDoc && cDoc && normDoc === cDoc) return true;
      if (normPhone.length >= 7 && cPhone && normPhone === cPhone) return true;
      return false;
    });
  }, [mode, customers, value.customerDocument, value.customerPhone]);

  const handleSelectCustomer = (c: Customer) => {
    onModeChange('existing');
    onChange({
      customerId: c.id,
      customerName: c.name,
      customerPhone: c.phone === 'N/A' ? '' : c.phone || '',
      customerDocument: c.documentId || '',
      customerCity: c.city || defaultCity || '',
      customerAddress: c.address || '',
    });
    setSearchQuery('');
    setIsDropdownOpen(false);
  };

  const handleSwitchToExisting = () => {
    onModeChange('existing');
    setIsDropdownOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 0);
  };

  const handleSwitchToNew = () => {
    onModeChange('new');
    setIsDropdownOpen(false);
    setSearchQuery('');
    // Clear previous linked registered customer fields so user enters fresh new customer data
    if (value.customerId) {
      onChange({
        customerId: '',
        customerName: '',
        customerPhone: '',
        customerDocument: '',
        customerCity: defaultCity || '',
        customerAddress: '',
      });
    } else {
      onChange({
        ...value,
        customerId: '',
        customerCity: value.customerCity || defaultCity || '',
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsDropdownOpen(true);
      return;
    }
    if (!isDropdownOpen || filteredCustomers.length === 0) {
      if (e.key === 'Escape') setIsDropdownOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % filteredCustomers.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + filteredCustomers.length) % filteredCustomers.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredCustomers[highlightedIdx] || filteredCustomers[0];
      if (target) handleSelectCustomer(target);
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
    }
  };

  const registeredCount = useMemo(
    () => customers.filter((c) => normalizeText(c.name) !== 'cliente mostrador').length,
    [customers]
  );

  return (
    <div ref={containerRef} className="space-y-3">
      {/* Mode Toggle Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-amber-600" />
          <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
            Datos del Cliente
          </span>
        </div>

        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={handleSwitchToExisting}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'existing'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3 h-3 text-amber-400" />
            <span>Cliente Registrado ({registeredCount})</span>
          </button>

          <button
            type="button"
            onClick={handleSwitchToNew}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'new'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3 h-3" />
            <span>+ Cliente Nuevo</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Existing Customer Picker */}
      {mode === 'existing' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Buscar cliente registrado por nombre, cédula o teléfono (${registeredCount} disponibles)...`}
              className="w-full pl-8 pr-8 py-2 text-xs rounded-lg border border-amber-300/80 bg-amber-50/40 focus:bg-white focus:outline-hidden focus:border-amber-500 text-slate-900 placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsDropdownOpen(true);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {isDropdownOpen && (
              <div className="absolute left-0 right-0 z-40 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
                {filteredCustomers.length > 0 ? (
                  <>
                    <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-semibold text-slate-500 flex items-center justify-between sticky top-0 z-10 border-b border-slate-100">
                      <span>
                        {searchQuery.trim()
                          ? `Coincidencias (${filteredCustomers.length})`
                          : `Clientes registrados (${registeredCount})`}
                      </span>
                      <span>Clic o Enter para seleccionar</span>
                    </div>
                    {filteredCustomers.map((c, idx) => {
                      const isHighlighted = idx === highlightedIdx;
                      const isSelected = value.customerId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectCustomer(c);
                          }}
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isHighlighted
                              ? 'bg-amber-50 text-slate-950'
                              : isSelected
                              ? 'bg-emerald-50/70 text-slate-900'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold truncate">{c.name}</span>
                              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5 flex-wrap">
                              {c.documentId ? (
                                <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                                  C.I./RIF: {c.documentId}
                                </span>
                              ) : (
                                <span className="text-slate-400">Sin cédula</span>
                              )}
                              {c.phone && c.phone !== 'N/A' && (
                                <span className="flex items-center gap-0.5">
                                  <Phone className="w-2.5 h-2.5 text-slate-400" />
                                  {c.phone}
                                </span>
                              )}
                              {c.city && (
                                <span className="flex items-center gap-0.5 font-sans text-slate-400">
                                  <MapPin className="w-2.5 h-2.5" />
                                  {c.city}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-amber-700 shrink-0">
                            Seleccionar
                          </span>
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <div className="px-3 py-3 text-center text-[11px] text-slate-500 space-y-2">
                    <p>
                      No se encontró ningún cliente registrado con{' '}
                      <strong className="text-slate-800">"{searchQuery}"</strong>.
                    </p>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        const typed = searchQuery.trim();
                        const looksLikeDoc = /^[VEJvej]-?\d+/.test(typed) || /^\d{6,10}$/.test(typed);
                        const looksLikePhone = /^0?4\d{2}/.test(typed.replace(/\D/g, ''));
                        onModeChange('new');
                        setIsDropdownOpen(false);
                        setSearchQuery('');
                        onChange({
                          customerId: '',
                          customerName: !looksLikeDoc && !looksLikePhone ? typed : '',
                          customerPhone: looksLikePhone ? typed : '',
                          customerDocument: looksLikeDoc ? typed.toUpperCase() : '',
                          customerCity: defaultCity || '',
                          customerAddress: '',
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-[11px] cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Registrar como Cliente Nuevo</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {selectedCustomer ? (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Cliente seleccionado: <strong className="font-bold">{selectedCustomer.name}</strong>
                </span>
                {selectedCustomer.documentId && (
                  <span className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-emerald-800">
                    {selectedCustomer.documentId}
                  </span>
                )}
                {selectedCustomer.phone && selectedCustomer.phone !== 'N/A' && (
                  <span className="font-mono text-[10px] text-emerald-800">
                    · {selectedCustomer.phone}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen(true);
                    searchInputRef.current?.focus();
                  }}
                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-950 underline cursor-pointer"
                >
                  Cambiar
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToNew}
                  className="text-[10px] font-bold text-amber-700 hover:text-amber-950 underline cursor-pointer"
                >
                  + Cliente Nuevo
                </button>
              </div>
            </div>
          ) : (
            <div className="px-3 py-2 rounded-lg bg-slate-50 border border-dashed border-slate-200 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>
                Busca y selecciona un cliente arriba, o haz clic en{' '}
                <strong className="text-slate-700">+ Cliente Nuevo</strong> si es primera vez que visita el taller.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: New Customer Info Banner */}
      {mode === 'new' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Cliente Nuevo:</strong> al guardar la orden, este cliente quedará guardado automáticamente en la base de datos de clientes.
              </span>
            </div>
          </div>

          {duplicateMatchInNewMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-950">
              <span>
                Ya existe un cliente registrado con esos datos:{' '}
                <strong>{duplicateMatchInNewMode.name}</strong>{' '}
                ({duplicateMatchInNewMode.documentId || 'Sin C.I.'} · {duplicateMatchInNewMode.phone})
              </span>
              <button
                type="button"
                onClick={() => handleSelectCustomer(duplicateMatchInNewMode)}
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-md text-[10px] cursor-pointer shrink-0"
              >
                Usar este cliente
              </button>
            </div>
          )}
        </div>
      )}

      {/* Customer Editable Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Nombre Completo *</label>
          <input
            type="text"
            required
            value={value.customerName}
            onChange={(e) => onChange({ ...value, customerName: e.target.value })}
            placeholder="Ej. Carlos Rodríguez"
            className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            {phoneRequired ? 'Celular / WhatsApp *' : 'Celular / WhatsApp (Opcional)'}
          </label>
          <input
            type="tel"
            required={phoneRequired}
            value={value.customerPhone}
            onChange={(e) => onChange({ ...value, customerPhone: e.target.value })}
            placeholder="Ej. 04141234567"
            className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Cédula / RIF</label>
          <input
            type="text"
            value={value.customerDocument}
            onChange={(e) => onChange({ ...value, customerDocument: e.target.value })}
            placeholder="Ej. V-19874521"
            className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono text-xs"
          />
        </div>
      </div>

      {mode === 'new' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Ciudad (Opcional)</label>
            <input
              type="text"
              value={value.customerCity}
              onChange={(e) => onChange({ ...value, customerCity: e.target.value })}
              placeholder={defaultCity ? `Ej. ${defaultCity}` : 'Ej. Valencia'}
              className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Dirección / Sector (Opcional)</label>
            <input
              type="text"
              value={value.customerAddress}
              onChange={(e) => onChange({ ...value, customerAddress: e.target.value })}
              placeholder="Ej. Urb. La Viña, Calle 3"
              className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
            />
          </div>
        </div>
      )}
    </div>
  );
};

function getBestRealProductImage(prod?: Product | null): string {
  if (!prod) return '';
  const imgs = getProductImages(prod, false);
  const real = imgs.find((u) => !isPresetFallbackImageUrl(u) && !isStaleViteAssetUrl(u));
  return real || '';
}

function getBestPartDisplayImage(item: SaleItem, products: Product[]): string {
  return resolveSaleItemImageUrl(item, products, false);
}

interface ServicePartsPickerProps {
  products: Product[];
  selectedParts: SaleItem[];
  bcvRate: number;
  onAddInventoryPart: (product: Product, qty: number) => void;
  onAddCustomPart: (
    name: string,
    unitPriceUSD: number,
    qty: number,
    options?: { saveToInventory?: boolean; initialStock?: number; imageUrl?: string }
  ) => void;
  validateStock?: boolean;
}

const ServicePartsPicker: React.FC<ServicePartsPickerProps> = ({
  products,
  selectedParts,
  bcvRate,
  onAddInventoryPart,
  onAddCustomPart,
  validateStock = true,
}) => {
  const [sourceMode, setSourceMode] = useState<'INVENTORY' | 'CUSTOM'>('INVENTORY');
  const [partSearch, setPartSearch] = useState('');
  const [qtyByProduct, setQtyByProduct] = useState<Record<string, number>>({});
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customSaveToInventory, setCustomSaveToInventory] = useState(false);
  const [customInitialStock, setCustomInitialStock] = useState<string>('1');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [isUploadingCustomPhoto, setIsUploadingCustomPhoto] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedParts.forEach((item) => {
      if (item.productId) {
        map.set(item.productId, (map.get(item.productId) || 0) + (Number(item.quantity) || 0));
      }
    });
    return map;
  }, [selectedParts]);

  const matchingProducts = useMemo(() => {
    const q = normalizeText(partSearch);
    const tokens = q.split(/\s+/).filter(Boolean);

    const scored = products
      .map((p) => {
        const nameNorm = normalizeText(p.name);
        const skuNorm = normalizeText(p.sku);
        const barcodeNorm = normalizeText(p.barcode);
        const brandNorm = normalizeText(p.brand);
        const compatNorm = normalizeText(p.compatibility);
        const locNorm = normalizeText(p.warehouseLocation);
        const catNorm = normalizeText(p.category);
        const variantSkusNorm = productHasVariants(p)
          ? p.variants!.map((v) => normalizeText(v.sku)).filter(Boolean)
          : [];
        const variantBarcodesNorm = productHasVariants(p)
          ? p.variants!.map((v) => normalizeText(v.barcode)).filter(Boolean)
          : [];
        const combined = `${nameNorm} ${skuNorm} ${barcodeNorm} ${brandNorm} ${compatNorm} ${locNorm} ${catNorm} ${variantSkusNorm.join(' ')} ${variantBarcodesNorm.join(' ')}`;

        if (tokens.length === 0) {
          return { product: p, score: !productTracksInventory(p) || p.stock > 0 ? 10 : 1 };
        }

        if (!tokens.every((t) => combined.includes(t))) {
          return { product: p, score: 0 };
        }

        let score = 40;
        if (
          skuNorm === q ||
          barcodeNorm === q ||
          variantSkusNorm.includes(q) ||
          variantBarcodesNorm.includes(q)
        ) {
          score += 100;
        }
        else if (nameNorm.startsWith(q)) score += 70;
        else if (nameNorm.includes(q)) score += 50;
        if (!productTracksInventory(p) || p.stock > 0) score += 15;
        return { product: p, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.product.stock - a.product.stock || a.product.name.localeCompare(b.product.name, 'es'));

    return scored.slice(0, 35).map((entry) => entry.product);
  }, [products, partSearch]);

  const handleClickAddInventory = (prod: Product) => {
    setLocalError(null);
    const qty = Math.max(1, Number(qtyByProduct[prod.id]) || 1);
    const alreadyUsed = selectedQtyMap.get(prod.id) || 0;
    const tracksInv = productTracksInventory(prod);
    const remaining = prod.stock - alreadyUsed;

    if (tracksInv && validateStock && qty > remaining) {
      setLocalError(
        remaining <= 0
          ? `"${prod.name}" ya no tiene stock disponible (${prod.stock} en almacén, ${alreadyUsed} en la orden).`
          : `Stock insuficiente para "${prod.name}". Disponibles restantes: ${remaining}.`
      );
      return;
    }

    onAddInventoryPart(prod, qty);
    setQtyByProduct((prev) => ({ ...prev, [prod.id]: 1 }));
  };

  const handleUploadCustomPartPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError('Selecciona una imagen válida (JPG, PNG o WebP).');
      return;
    }
    setLocalError(null);
    setIsUploadingCustomPhoto(true);
    try {
      const prefix = customName.trim() || 'repuesto_taller';
      const storageUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
      setCustomImageUrl(storageUrl);
    } catch (err: any) {
      setLocalError(err?.message || 'No se pudo subir la foto del repuesto.');
    } finally {
      setIsUploadingCustomPhoto(false);
    }
  };

  const handleClickAddCustom = () => {
    setLocalError(null);
    const trimmedName = customName.trim();
    const price = parseFloat(customPrice) || 0;
    const qty = Math.max(1, Number(customQty) || 1);

    if (!trimmedName) {
      setLocalError('Escribe el nombre del repuesto o insumo nuevo.');
      return;
    }
    if (price <= 0) {
      setLocalError('Ingresa un precio válido en USD ($) mayor a 0.');
      return;
    }

    const parsedStock = Math.max(qty, parseInt(customInitialStock, 10) || qty);
    onAddCustomPart(trimmedName, price, qty, {
      saveToInventory: customSaveToInventory,
      initialStock: customSaveToInventory ? parsedStock : undefined,
      imageUrl: customImageUrl || undefined,
    });
    setCustomName('');
    setCustomPrice('');
    setCustomQty(1);
    setCustomSaveToInventory(false);
    setCustomInitialStock('1');
    setCustomImageUrl('');
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
          <Boxes className="w-3.5 h-3.5 text-amber-600" />
          <span>Agregar Repuesto / Insumo a la Orden:</span>
        </span>

        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSourceMode('INVENTORY');
              setLocalError(null);
            }}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              sourceMode === 'INVENTORY'
                ? 'bg-slate-900 text-amber-400 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Del Inventario ({products.filter((p) => !productTracksInventory(p) || p.stock > 0).length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('CUSTOM');
              setLocalError(null);
            }}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              sourceMode === 'CUSTOM'
                ? 'bg-amber-500 text-slate-950 font-bold shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            + Crear Repuesto Nuevo
          </button>
        </div>
      </div>

      {localError && (
        <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center justify-between gap-2">
          <span>{localError}</span>
          <button
            type="button"
            onClick={() => setLocalError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {sourceMode === 'INVENTORY' ? (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={partSearch}
              onChange={(e) => setPartSearch(e.target.value)}
              placeholder="Buscar repuesto en almacén por nombre, SKU, código de barra, marca, moto o estante..."
              className="w-full pl-8 pr-8 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:border-amber-500 text-slate-900 placeholder:text-slate-400"
            />
            {partSearch && (
              <button
                type="button"
                onClick={() => setPartSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl max-h-52 overflow-y-auto divide-y divide-slate-100 shadow-2xs">
            {matchingProducts.length > 0 ? (
              matchingProducts.map((prod) => {
                const tracksInv = productTracksInventory(prod);
                const alreadyInOrder = selectedQtyMap.get(prod.id) || 0;
                const availableNow = prod.stock - alreadyInOrder;
                const rowQty = Math.max(1, Number(qtyByProduct[prod.id]) || 1);
                const isOutOfStock = tracksInv && (validateStock ? availableNow <= 0 : prod.stock <= 0);

                return (
                  <div
                    key={prod.id}
                    className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition-colors ${
                      isOutOfStock ? 'bg-slate-50/70 opacity-75' : 'hover:bg-amber-50/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 whitespace-normal break-words">{prod.name}</span>
                        <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                          {prod.sku}
                        </span>
                        {prod.brand && (
                          <span className="text-[10px] text-slate-500 font-medium">· {prod.brand}</span>
                        )}
                      </div>
                      {prod.description && (
                        <p className="text-[10px] text-slate-500 whitespace-normal break-words leading-snug mt-0.5">
                          {prod.description}
                        </p>
                      )}
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 flex-wrap">
                        <span
                          className={`font-bold px-1.5 py-0.5 rounded tabular-nums ${
                            !tracksInv
                              ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              : availableNow > 3
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : availableNow > 0
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {!tracksInv
                            ? `Bajo pedido (${prod.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL})`
                            : `Stock: ${prod.stock}${alreadyInOrder > 0 ? ` (${alreadyInOrder} en orden)` : ''}`}
                        </span>
                        {prod.warehouseLocation && (
                          <span className="text-slate-600 font-medium">
                            Ubicación: {prod.warehouseLocation}
                          </span>
                        )}
                        {prod.compatibility && (
                          <span className="text-slate-400 whitespace-normal break-words">
                            Compat: {prod.compatibility}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-right">
                        <span className="font-mono font-bold text-slate-900 block tabular-nums">
                          {formatUSD(prod.salePrice)}
                        </span>
                        <span className="font-mono text-[10px] text-emerald-700 block tabular-nums">
                          {formatBs(prod.salePrice * bcvRate)}
                        </span>
                      </div>

                      <input
                        type="number"
                        min={1}
                        max={validateStock ? Math.max(1, availableNow) : undefined}
                        value={rowQty}
                        onChange={(e) =>
                          setQtyByProduct((prev) => ({
                            ...prev,
                            [prod.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-12 p-1.5 text-center font-mono font-bold text-xs rounded-lg border border-slate-200 bg-slate-50"
                        title="Cantidad"
                      />

                      <button
                        type="button"
                        onClick={() => handleClickAddInventory(prod)}
                        disabled={isOutOfStock}
                        className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3 text-amber-400" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-500 space-y-2">
                <p>
                  No se encontró ningún repuesto en almacén con{' '}
                  <strong className="text-slate-800">"{partSearch}"</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('CUSTOM');
                    setCustomName(partSearch.trim());
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-[11px] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Crear "{partSearch.trim() || 'repuesto'}" como Nuevo</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-[11px] text-slate-600">
            Crea un repuesto o material nuevo en el momento (ej. cuero antiresbalante, espuma, grapas, base) y elige si también deseas guardarlo en el inventario.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-6">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Nombre del repuesto o material (ej. Cuero antiresbalante, Espuma...)"
                className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2 py-1.5">
                <span className="text-slate-400 text-xs font-mono mr-1">$</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="Precio USD"
                  className="w-full font-mono font-bold text-xs focus:outline-hidden"
                />
              </div>
              {parseFloat(customPrice) > 0 && (
                <span className="text-[10px] text-emerald-700 font-mono block mt-0.5">
                  = {formatBs((parseFloat(customPrice) || 0) * bcvRate)}
                </span>
              )}
            </div>
            <div className="sm:col-span-1">
              <input
                type="number"
                min={1}
                value={customQty}
                onChange={(e) => {
                  const nextQty = Math.max(1, Number(e.target.value) || 1);
                  setCustomQty(nextQty);
                  if ((parseInt(customInitialStock, 10) || 0) < nextQty) {
                    setCustomInitialStock(String(nextQty));
                  }
                }}
                title="Cantidad"
                className="w-full p-2 text-center font-mono font-bold rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={handleClickAddCustom}
                className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1 text-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSaveToInventory}
                  onChange={(e) => setCustomSaveToInventory(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                />
                <span>Guardar también en el inventario para futuras órdenes</span>
              </label>

              <div className="inline-flex items-center gap-2">
                {customImageUrl && (
                  <div className="relative w-8 h-8 rounded-md overflow-hidden border border-slate-300 bg-white shrink-0">
                    <img
                      src={getDisplayImageUrl(customImageUrl)}
                      alt="Vista previa repuesto"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomImageUrl('')}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      title="Quitar foto"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer transition-colors">
                  {isUploadingCustomPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  <span>
                    {isUploadingCustomPhoto
                      ? 'Subiendo foto...'
                      : customImageUrl
                      ? 'Cambiar foto'
                      : 'Foto del repuesto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadCustomPartPhoto}
                    disabled={isUploadingCustomPhoto}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {customSaveToInventory && (
              <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                <span className="font-semibold">Stock inicial:</span>
                <input
                  type="number"
                  min={customQty}
                  value={customInitialStock}
                  onChange={(e) => setCustomInitialStock(e.target.value)}
                  className="w-14 px-1.5 py-0.5 text-center font-mono font-bold bg-white border border-emerald-300 rounded text-xs"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface SelectedPartsTableProps {
  parts: SaleItem[];
  products?: Product[];
  bcvRate: number;
  onUpdateQty: (index: number, newQty: number) => void;
  onUpdatePrice: (index: number, newPrice: number) => void;
  onUpdatePhoto?: (index: number, imageUrl: string) => void;
  onRemove: (index: number) => void;
  emptyText?: string;
}

const SelectedPartsTable: React.FC<SelectedPartsTableProps> = ({
  parts,
  products = [],
  bcvRate,
  onUpdateQty,
  onUpdatePrice,
  onUpdatePhoto,
  onRemove,
  emptyText = 'No hay repuestos asignados a esta orden. Busca en el almacén o agrega repuestos externos arriba.',
}) => {
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [privatePhotoUrls, setPrivatePhotoUrls] = useState<Record<string, boolean>>({});
  const [failedPhotoUrls, setFailedPhotoUrls] = useState<Record<string, boolean>>({});

  const handleRowPhotoUpload = async (
    index: number,
    item: SaleItem,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdatePhoto) return;
    if (!file.type.startsWith('image/')) {
      setPhotoUploadError('Selecciona una imagen válida (JPG, PNG o WebP).');
      return;
    }
    setPhotoUploadError(null);
    setUploadingIdx(index);
    try {
      const previousPhoto = getBestPartDisplayImage(item, products);
      const prefix = item.sku || item.name || 'repuesto_taller';
      const storageUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
      if (previousPhoto) {
        setPrivatePhotoUrls((prev) => {
          if (!prev[previousPhoto]) return prev;
          const next = { ...prev };
          delete next[previousPhoto];
          return next;
        });
        setFailedPhotoUrls((prev) => {
          if (!prev[previousPhoto]) return prev;
          const next = { ...prev };
          delete next[previousPhoto];
          return next;
        });
      }
      setFailedPhotoUrls((prev) => {
        if (!prev[storageUrl]) return prev;
        const next = { ...prev };
        delete next[storageUrl];
        return next;
      });
      onUpdatePhoto(index, storageUrl);
    } catch (err: any) {
      setPhotoUploadError(err?.message || 'No se pudo subir la foto del repuesto.');
    } finally {
      setUploadingIdx((prev) => (prev === index ? null : prev));
    }
  };

  if (parts.length === 0) {
    return (
      <div className="p-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-slate-400 text-xs">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {photoUploadError && (
        <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center justify-between gap-2">
          <span>{photoUploadError}</span>
          <button
            type="button"
            onClick={() => setPhotoUploadError(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase font-bold tracking-wider border-b border-slate-200">
            <tr>
              <th className="py-2 px-2.5 w-16 text-center">Foto</th>
              <th className="py-2 px-3">Repuesto / Pieza</th>
              <th className="py-2 px-3 w-28 text-center">Cantidad</th>
              <th className="py-2 px-3 w-28 text-right">Precio Unit ($)</th>
              <th className="py-2 px-3 w-32 text-right">Total ($ / Bs)</th>
              <th className="py-2 px-3 w-12 text-center">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {parts.map((item, pIdx) => {
              const resolvedPhoto = getBestPartDisplayImage(item, products);
              const displayPhotoSrc = resolvedPhoto ? getDisplayImageUrl(resolvedPhoto) : '';
              const isUploading = uploadingIdx === pIdx;
              const isPrivatePhoto = Boolean(resolvedPhoto && privatePhotoUrls[resolvedPhoto]);
              const isFailedPhoto = Boolean(resolvedPhoto && failedPhotoUrls[resolvedPhoto]);
              return (
                <tr key={`${item.productId || item.sku || item.name}-${pIdx}`} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2 px-2 text-center align-middle">
                    <div className="flex flex-col items-center gap-1">
                      <div
                        className={`w-10 h-10 rounded-lg border overflow-hidden flex items-center justify-center shrink-0 ${
                          isPrivatePhoto
                            ? 'border-amber-400 bg-amber-50'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        {isUploading ? (
                          <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                        ) : resolvedPhoto && displayPhotoSrc && !isFailedPhoto ? (
                          <img
                            key={displayPhotoSrc}
                            src={displayPhotoSrc}
                            alt={item.name}
                            crossOrigin={isExternalHttpUrl(displayPhotoSrc) ? 'anonymous' : undefined}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              if (
                                isGoogleDriveUrl(resolvedPhoto) &&
                                !e.currentTarget.dataset.fallbackIdx
                              ) {
                                setPrivatePhotoUrls((prev) =>
                                  prev[resolvedPhoto] ? prev : { ...prev, [resolvedPhoto]: true }
                                );
                              }
                              handleServicePhotoImgError(e, resolvedPhoto, () => {
                                setFailedPhotoUrls((prev) =>
                                  prev[resolvedPhoto] ? prev : { ...prev, [resolvedPhoto]: true }
                                );
                              });
                            }}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      {onUpdatePhoto && (
                        <label
                          className={`inline-flex items-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                            isPrivatePhoto
                              ? 'text-rose-700 hover:text-rose-900'
                              : 'text-amber-700 hover:text-amber-900'
                          }`}
                          title={
                            isPrivatePhoto
                              ? 'Esta foto está privada en Google Drive y puede no salir en el PDF. Haz clic para resubirla pública.'
                              : resolvedPhoto
                                ? 'Cambiar foto del repuesto'
                                : 'Subir foto para que salga en el PDF'
                          }
                        >
                          <Camera className="w-2.5 h-2.5" />
                          <span>{isPrivatePhoto ? 'Resubir' : resolvedPhoto ? 'Cambiar' : 'Subir'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleRowPhotoUpload(pIdx, item, e)}
                            disabled={isUploading}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </td>

                  <td className="py-2 px-3">
                    <span className="font-semibold text-slate-900 block">{item.name}</span>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          item.productId
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        <Tag className="w-2.5 h-2.5" />
                        <span>{item.productId ? 'Almacén' : 'No guardado / Externo'}</span>
                      </span>
                      {isPrivatePhoto && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                          title="Archivo privado en Google Drive. Resube la foto o compártela como pública para que aparezca en el PDF."
                        >
                          <AlertCircle className="w-2.5 h-2.5" />
                          <span>Foto privada en Drive · Resubir</span>
                        </span>
                      )}
                      {item.sku && (
                        <span className="text-[10px] text-slate-400 font-mono">{item.sku}</span>
                      )}
                    </div>
                  </td>

                  <td className="py-2 px-3 text-center">
                    <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(pIdx, item.quantity - 1)}
                        className="w-5 h-5 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded cursor-pointer font-bold"
                      >
                        -
                      </button>
                      <span className="font-mono font-bold w-6 text-center text-xs tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(pIdx, item.quantity + 1)}
                        className="w-5 h-5 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded cursor-pointer font-bold"
                      >
                        +
                      </button>
                    </div>
                  </td>

                  <td className="py-2 px-3 text-right">
                    <div className="inline-flex items-center gap-0.5">
                      <span className="text-slate-400 font-mono text-[10px]">$</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={item.unitPrice}
                        onChange={(e) => onUpdatePrice(pIdx, parseFloat(e.target.value) || 0)}
                        className="w-16 p-1 text-right font-mono font-bold text-xs border border-slate-200 rounded bg-white tabular-nums"
                      />
                    </div>
                  </td>

                  <td className="py-2 px-3 text-right">
                    <span className="font-mono font-bold text-slate-950 block tabular-nums">
                      {formatUSD(item.total)}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-700 block tabular-nums">
                      {formatBs(item.total * bcvRate)}
                    </span>
                  </td>

                  <td className="py-2 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => onRemove(pIdx)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                      title="Eliminar repuesto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface TechnicianSearchPickerProps {
  technicians: Technician[];
  selectedId?: string;
  selectedName?: string;
  onSelect: (tech: { id: string; name: string; phone: string } | null) => void;
  onOpenCreateTech?: (prefillName?: string) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  size?: 'sm' | 'md';
}

const TechnicianSearchPicker: React.FC<TechnicianSearchPickerProps> = ({
  technicians,
  selectedId,
  selectedName,
  onSelect,
  onOpenCreateTech,
  placeholder = 'Buscar técnico registrado...',
  emptyOptionLabel,
  size = 'md',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeTechnicians = useMemo(
    () =>
      [...technicians]
        .filter((t) => t.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [technicians]
  );

  const matchedTech = useMemo(() => {
    if (selectedId) {
      const byId = technicians.find((t) => t.id === selectedId);
      if (byId) return byId;
    }
    const cleanName = (selectedName || '').trim();
    if (cleanName) {
      const norm = normalizeText(cleanName);
      return technicians.find((t) => normalizeText(t.name) === norm);
    }
    return undefined;
  }, [technicians, selectedId, selectedName]);

  const filteredTechnicians = useMemo(() => {
    const qText = normalizeText(query);
    if (!qText) return activeTechnicians;

    const tokens = qText.split(/\s+/).filter(Boolean);
    const qDigits = normalizePhoneDigits(query);

    return activeTechnicians
      .map((t) => {
        const nameNorm = normalizeText(t.name);
        const specNorm = normalizeText(t.specialty);
        const docNorm = normalizeDoc(t.documentId).toLowerCase();
        const phoneDigits = normalizePhoneDigits(t.phone);
        const combined = `${nameNorm} ${specNorm} ${docNorm} ${phoneDigits}`;

        const matchesTokens =
          tokens.length > 0 && tokens.every((tok) => combined.includes(tok));
        const matchesDigits = qDigits.length >= 2 && phoneDigits.includes(qDigits);

        if (!matchesTokens && !matchesDigits) {
          return { tech: t, score: 0 };
        }

        let score = 40;
        if (nameNorm === qText) score += 120;
        else if (nameNorm.startsWith(qText)) score += 90;
        else if (nameNorm.includes(qText)) score += 65;
        if (specNorm.includes(qText)) score += 25;
        return { tech: t, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.tech.name.localeCompare(b.tech.name, 'es'))
      .map((item) => item.tech);
  }, [activeTechnicians, query]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const desiredWidth = Math.max(rect.width, size === 'sm' ? 275 : 310);
    const clampedWidth = Math.min(desiredWidth, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewportWidth - clampedWidth - 8));

    const estimatedMenuHeight = 290;
    const spaceBelow = viewportHeight - rect.bottom;
    const openAbove = spaceBelow < estimatedMenuHeight && rect.top > spaceBelow;

    setMenuStyle(
      openAbove
        ? {
            position: 'fixed',
            bottom: viewportHeight - rect.top + 4,
            left,
            width: clampedWidth,
            zIndex: 100,
          }
        : {
            position: 'fixed',
            top: rect.bottom + 4,
            left,
            width: clampedWidth,
            zIndex: 100,
          }
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, isOpen]);

  const handleChoose = (tech: Technician) => {
    onSelect({ id: tech.id, name: tech.name, phone: tech.phone || '' });
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredTechnicians.length > 0 ? (prev + 1) % filteredTechnicians.length : 0
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredTechnicians.length > 0
          ? (prev - 1 + filteredTechnicians.length) % filteredTechnicians.length
          : 0
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredTechnicians[highlightedIdx] || filteredTechnicians[0];
      if (target) {
        handleChoose(target);
      }
    }
  };

  const displayName = matchedTech?.name || (selectedName || '').trim();
  const hasSelection = Boolean(displayName);

  return (
    <div ref={triggerRef} className="relative w-full">
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={`w-full flex items-center justify-between gap-1.5 rounded-lg border transition-colors cursor-pointer select-none ${
          isOpen
            ? 'border-amber-500 bg-white ring-2 ring-amber-500/20'
            : hasSelection
            ? 'border-slate-300 bg-white hover:border-amber-400'
            : 'border-slate-300 bg-slate-50 hover:bg-white hover:border-amber-400'
        } ${size === 'sm' ? 'px-2 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'}`}
        title={displayName || placeholder}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Search
            className={`${
              size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5'
            } ${hasSelection ? 'text-amber-600' : 'text-slate-400'} shrink-0`}
          />
          {hasSelection ? (
            <span className="font-semibold text-slate-900 truncate">
              {displayName}
            </span>
          ) : (
            <span className="text-slate-400 truncate">{placeholder}</span>
          )}
          {matchedTech && size === 'md' && (
            <span className="hidden sm:inline-block shrink-0 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-mono font-bold text-amber-800">
              {matchedTech.commissionRate}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasSelection && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(null);
                setQuery('');
              }}
              className="p-0.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
              title="Quitar técnico seleccionado"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              isOpen ? 'rotate-180 text-amber-600' : ''
            }`}
          />
        </div>
      </div>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            style={menuStyle}
            className="bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden animate-in fade-in duration-100"
          >
            {/* Search Input Header */}
            <div className="p-2 border-b border-slate-100 bg-slate-50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-amber-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Buscar técnico por nombre, especialidad o tel..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-amber-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Option to reset / inherit order technician */}
            {emptyOptionLabel && (
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  setQuery('');
                  setIsOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 border-b border-slate-100 cursor-pointer flex items-center justify-between"
              >
                <span>{emptyOptionLabel}</span>
                {!hasSelection && <Check className="w-3 h-3 text-amber-600" />}
              </button>
            )}

            {/* Filtered Registered Technicians */}
            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
              {filteredTechnicians.length > 0 ? (
                filteredTechnicians.map((tech, idx) => {
                  const isSelected =
                    matchedTech?.id === tech.id ||
                    (!matchedTech && normalizeText(selectedName) === normalizeText(tech.name));
                  const isHighlighted = idx === highlightedIdx;

                  return (
                    <button
                      key={tech.id}
                      type="button"
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleChoose(tech)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50/90'
                          : isHighlighted
                          ? 'bg-slate-50'
                          : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 text-xs truncate">
                            {tech.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                            {tech.commissionRate}%
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5 truncate">
                          {tech.specialty && <span>{tech.specialty}</span>}
                          {tech.phone && (
                            <span className="font-mono text-slate-400">· {tech.phone}</span>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="px-3 py-4 text-center text-[11px] text-slate-500 space-y-2">
                  <p>
                    {activeTechnicians.length === 0
                      ? 'No hay técnicos preguardados todavía.'
                      : `No se encontró ningún técnico para "${query}".`}
                  </p>
                </div>
              )}
            </div>

            {onOpenCreateTech && (
              <div className="p-2 border-t border-slate-100 bg-slate-50">
                <button
                  type="button"
                  onClick={() => {
                    const typed = query.trim();
                    setIsOpen(false);
                    setQuery('');
                    onOpenCreateTech(typed || undefined);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {query.trim()
                      ? `+ Pre-guardar "${query.trim()}"`
                      : '+ Pre-guardar Nuevo Técnico'}
                  </span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

interface ServiceTechnicianSelectorProps {
  technicians: Technician[];
  selectedId: string;
  selectedName: string;
  selectedPhone: string;
  onChange: (next: { id: string; name: string; phone: string }) => void;
  onOpenCreateTech: (prefillName?: string) => void;
  onOpenEditTech: (tech: Technician) => void;
}

const ServiceTechnicianSelector: React.FC<ServiceTechnicianSelectorProps> = ({
  technicians,
  selectedId,
  selectedName,
  selectedPhone,
  onChange,
  onOpenCreateTech,
  onOpenEditTech,
}) => {
  const activeTechnicians = useMemo(
    () =>
      [...technicians]
        .filter((t) => t.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [technicians]
  );

  const matchedTech = useMemo(() => {
    if (selectedId) {
      const byId = technicians.find((t) => t.id === selectedId);
      if (byId) return byId;
    }
    if (selectedName.trim()) {
      const norm = normalizeText(selectedName);
      return technicians.find((t) => normalizeText(t.name) === norm);
    }
    return undefined;
  }, [technicians, selectedId, selectedName]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="font-semibold text-slate-700 flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-amber-600" />
          <span>Técnico Principal Asignado</span>
        </label>
        <button
          type="button"
          onClick={() => onOpenCreateTech()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-3 h-3" />
          <span>+ Pre-guardar Técnico</span>
        </button>
      </div>

      <TechnicianSearchPicker
        technicians={technicians}
        selectedId={selectedId}
        selectedName={selectedName}
        placeholder={
          activeTechnicians.length > 0
            ? 'Buscar técnico registrado por nombre o especialidad...'
            : 'Sin técnicos registrados (haz clic en "+ Pre-guardar Técnico")'
        }
        emptyOptionLabel="-- Sin técnico principal asignado --"
        size="md"
        onSelect={(next) => {
          if (!next) {
            onChange({ id: '', name: '', phone: '' });
          } else {
            onChange(next);
          }
        }}
        onOpenCreateTech={(prefill) => onOpenCreateTech(prefill)}
      />

      {/* Quick chips when there are saved technicians */}
      {activeTechnicians.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {activeTechnicians.slice(0, 6).map((t) => {
            const isSelected = matchedTech?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ id: t.id, name: t.name, phone: t.phone || '' })}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer border transition-colors ${
                  isSelected
                    ? 'bg-slate-900 text-amber-400 border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {t.name} ({t.commissionRate}%)
              </button>
            );
          })}
        </div>
      )}

      {/* Info strip of selected pre-saved technician */}
      {matchedTech ? (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 flex-wrap text-emerald-950">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="font-bold">{matchedTech.name}</span>
            {matchedTech.specialty && (
              <span className="text-emerald-800">· {matchedTech.specialty}</span>
            )}
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800">
              {matchedTech.commissionRate}% com.
            </span>
            {hasValidWhatsAppPhone(matchedTech.phone) ? (
              <span className="font-mono text-[10px] text-emerald-800 flex items-center gap-1">
                <Phone className="w-2.5 h-2.5" />
                {matchedTech.phone}
              </span>
            ) : (
              <span className="text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                Sin WhatsApp registrado
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenEditTech(matchedTech)}
            className="text-[10px] font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer shrink-0"
          >
            Editar datos
          </button>
        </div>
      ) : selectedName.trim() ? (
        <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px] text-amber-900">
          <span>
            Técnico asignado manual: <strong>{selectedName}</strong>
            {selectedPhone ? ` (${selectedPhone})` : ''}
          </span>
          <button
            type="button"
            onClick={() => onOpenCreateTech(selectedName)}
            className="text-[10px] font-bold underline cursor-pointer shrink-0"
          >
            Guardar en catálogo
          </button>
        </div>
      ) : null}
    </div>
  );
};

const handleServicePhotoImgError = (
  e: React.SyntheticEvent<HTMLImageElement>,
  rawUrl?: string,
  onFinalError?: () => void
) => {
  const target = e.currentTarget;
  if (target.dataset.fallbackStep === 'done') return;

  let cursor = parseInt(target.dataset.fallbackStep || '0', 10) || 0;
  const sourceUrl = rawUrl || target.src || '';
  const normalized = normalizeImageUrl(sourceUrl);

  const candidates: string[] = [];
  if (isGoogleDriveUrl(sourceUrl) || isGoogleDriveUrl(normalized)) {
    const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(normalized)}`;
    candidates.push(proxyUrl, ...getGoogleDriveFallbackCandidates(sourceUrl, 1200));
  } else if (normalized && /^https?:\/\//i.test(normalized)) {
    candidates.push(`/api/image-proxy?url=${encodeURIComponent(normalized)}`);
  }

  const uniqueCandidates = Array.from(new Set(candidates)).filter(Boolean);
  const currentAttr = target.getAttribute('src') || '';

  while (cursor < uniqueCandidates.length) {
    const nextUrl = uniqueCandidates[cursor];
    cursor += 1;
    if (nextUrl !== currentAttr && nextUrl !== target.src) {
      target.dataset.fallbackStep = String(cursor);
      target.src = nextUrl;
      return;
    }
  }

  target.dataset.fallbackStep = 'done';
  onFinalError?.();
};

interface OrderPhotoThumbnailProps {
  url: string;
  alt: string;
  title: string;
  borderClass: string;
  onClick: () => void;
}

const OrderPhotoThumbnail: React.FC<OrderPhotoThumbnailProps> = ({
  url,
  alt,
  title,
  borderClass,
  onClick,
}) => {
  const displaySrc = useMemo(() => getDisplayImageUrl(url), [url]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [displaySrc]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative w-24 h-20 rounded-lg overflow-hidden border ${borderClass} bg-slate-900 shrink-0 group cursor-pointer`}
      title={failed ? 'No se pudo cargar la foto (verifica permisos en Google Drive)' : title}
    >
      {failed ? (
        <div className="w-full h-full bg-amber-50 flex flex-col items-center justify-center p-1.5 text-center gap-0.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="text-[9px] font-bold text-amber-900 leading-tight">
            {isGoogleDriveUrl(url) ? 'Drive privado' : 'Error imagen'}
          </span>
        </div>
      ) : (
        <>
          <img
            key={displaySrc}
            src={displaySrc}
            alt={alt}
            crossOrigin={isExternalHttpUrl(displaySrc) ? 'anonymous' : undefined}
            referrerPolicy="no-referrer"
            onError={(e) => handleServicePhotoImgError(e, url, () => setFailed(true))}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
          <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/40 transition-colors flex items-center justify-center">
            <Eye className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
          </span>
        </>
      )}
    </button>
  );
};

interface SeatPhotoUploaderProps {
  label: string;
  helperText: string;
  required?: boolean;
  value: string;
  onChange: (imageUrl: string) => void;
  onPreview?: (src: string, title: string) => void;
  accent?: 'purple' | 'emerald';
}

const SeatPhotoUploader: React.FC<SeatPhotoUploaderProps> = ({
  label,
  helperText,
  required = false,
  value,
  onChange,
  onPreview,
  accent = 'purple',
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [showReplaceLinkInput, setShowReplaceLinkInput] = useState(false);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizedValue = useMemo(() => normalizeImageUrl(value), [value]);
  const displaySrc = useMemo(() => getDisplayImageUrl(value), [value]);

  useEffect(() => {
    setImgLoadFailed(false);
  }, [displaySrc]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Selecciona un archivo de imagen válido (JPG, PNG, WEBP).');
      return;
    }
    setUploadError(null);
    setImgLoadFailed(false);
    setIsProcessing(true);
    try {
      const storageUrl = await uploadImageToGoogleDrive(file, 'service-orders', 'taller', 1080, 0.82);
      onChange(storageUrl);
      setShowReplaceLinkInput(false);
      setLinkInput('');
    } catch (err: any) {
      console.warn('Error subiendo foto de orden de taller a Google Drive:', err);
      setUploadError(
        err?.message || 'No se pudo subir la foto a Google Drive. Conecta tu cuenta e intenta nuevamente.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const applyLinkValue = (candidateRaw: string, silentIfEmpty = false) => {
    const raw = extractFirstHttpUrl(candidateRaw);
    if (!raw) {
      if (!silentIfEmpty) {
        setUploadError('Pega un enlace válido de Google Drive o URL de imagen.');
      }
      return;
    }
    if (!/^https?:\/\//i.test(raw)) {
      setUploadError('El enlace debe comenzar con https:// o http://');
      return;
    }
    if (isGoogleDriveFolderUrl(raw)) {
      setUploadError(
        'Este enlace es de una carpeta de Google Drive, no de una foto. Abre la imagen dentro de Drive y copia el enlace del archivo.'
      );
      return;
    }
    const normalized = normalizeImageUrl(raw);
    setUploadError(null);
    setImgLoadFailed(false);
    onChange(normalized);
    setLinkInput('');
    setShowReplaceLinkInput(false);
  };

  const handleApplyLink = () => {
    applyLinkValue(linkInput, false);
  };

  const handlePasteLink = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData('text') || '';
    const extracted = extractFirstHttpUrl(pasted);
    if (extracted && /^https?:\/\//i.test(extracted)) {
      e.preventDefault();
      if (isGoogleDriveFolderUrl(extracted)) {
        setLinkInput(extracted);
        setUploadError(
          'Este enlace es de una carpeta de Google Drive, no de una foto. Abre la imagen dentro de Drive y copia el enlace del archivo.'
        );
        return;
      }
      applyLinkValue(extracted, true);
    }
  };

  const borderStyles =
    accent === 'emerald'
      ? value
        ? 'border-emerald-300 bg-emerald-50/40'
        : 'border-slate-300 bg-slate-50/70'
      : value
      ? 'border-purple-300 bg-purple-50/40'
      : required
      ? 'border-purple-300 border-dashed bg-purple-50/30'
      : 'border-slate-300 border-dashed bg-slate-50/70';

  const isDriveLink = isGoogleDriveUrl(value || normalizedValue);

  return (
    <div className={`rounded-xl border-2 p-3.5 transition-colors space-y-2.5 ${borderStyles}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
            <Camera
              className={`w-3.5 h-3.5 ${accent === 'emerald' ? 'text-emerald-600' : 'text-purple-600'}`}
            />
            <span>{label}</span>
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5">{helperText}</p>
        </div>
        {required ? (
          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px] uppercase shrink-0">
            Obligatoria
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-600 font-semibold text-[10px] uppercase shrink-0">
            Opcional
          </span>
        )}
      </div>

      {/* Hidden inputs for Camera and Computer / Gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />

      {isProcessing ? (
        <div className="h-36 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
          <span className="text-xs font-semibold">Subiendo y optimizando foto...</span>
        </div>
      ) : value ? (
        <div className="space-y-2">
          <div className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-900 h-40">
            <img
              key={displaySrc}
              src={displaySrc}
              alt={label}
              crossOrigin={isExternalHttpUrl(displaySrc) ? 'anonymous' : undefined}
              referrerPolicy="no-referrer"
              onClick={() => onPreview?.(normalizedValue, label)}
              onError={(e) =>
                handleServicePhotoImgError(e, value, () => setImgLoadFailed(true))
              }
              className="w-full h-full object-cover cursor-pointer group-hover:opacity-90 transition-opacity"
            />
            {isDriveLink && (
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-blue-600/90 text-white text-[10px] font-bold inline-flex items-center gap-1">
                <Link2 className="w-3 h-3" />
                <span>Google Drive</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => onPreview?.(normalizedValue, label)}
              className="absolute top-2 right-2 px-2 py-1 rounded-md bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Ver foto en grande"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Ver</span>
            </button>
          </div>
          {imgLoadFailed && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
              No se pudo cargar la imagen. Si es un enlace de Google Drive, verifica que el archivo esté compartido como <strong>«Cualquier persona con el enlace»</strong> (y no en «Restringido»).
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex-1 px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-purple-600" />
              <span>Cámara</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 px-2 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-slate-600" />
              <span>PC / Galería</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowReplaceLinkInput((prev) => !prev);
                setLinkInput(value);
                setUploadError(null);
              }}
              className={`flex-1 px-2 py-1.5 rounded-lg border font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                showReplaceLinkInput
                  ? 'bg-blue-50 border-blue-400 text-blue-800'
                  : 'bg-white hover:bg-blue-50 border-slate-300 text-blue-700'
              }`}
              title="Cambiar usando link de Google Drive o URL"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Link Drive</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setShowReplaceLinkInput(false);
                setImgLoadFailed(false);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
              title="Eliminar foto"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          {showReplaceLinkInput && (
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onPaste={handlePasteLink}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyLink();
                  }
                }}
                placeholder="Pega el link de Google Drive o URL de imagen..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500/30"
              />
              <button
                type="button"
                onClick={handleApplyLink}
                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                Aplicar
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg bg-white/90 border border-dashed border-slate-300 flex flex-col items-center justify-center gap-2.5 p-3 text-center">
          <ImageIcon className="w-6 h-6 text-slate-300" />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors ${
                accent === 'emerald'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-purple-600 hover:bg-purple-700 text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Tomar Foto</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Subir desde PC</span>
            </button>
          </div>
          <GoogleDriveConnectCard compact className="w-full text-left" />
          <div className="w-full pt-2 border-t border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Link2 className="w-3.5 h-3.5 text-blue-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    if (uploadError) setUploadError(null);
                  }}
                  onPaste={handlePasteLink}
                  onBlur={() => {
                    if (linkInput.trim()) {
                      applyLinkValue(linkInput, true);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyLink();
                    }
                  }}
                  placeholder="O pega el link de Google Drive / URL..."
                  className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-blue-400 text-[11px] text-slate-800 focus:outline-hidden"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyLink}
                disabled={!linkInput.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-[11px] cursor-pointer shrink-0 transition-colors"
              >
                Usar Link
              </button>
            </div>
            <p className="text-[10px] text-slate-400 text-left">
              En Google Drive: Compartir → «Cualquier persona con el enlace» → Copiar enlace.
            </p>
          </div>
        </div>
      )}

      {uploadError && (
        <p className="text-[11px] text-rose-700 font-semibold flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{uploadError}</span>
        </p>
      )}
    </div>
  );
};

export interface ServiceOrdersViewProps {
  mode?: 'ALL' | 'MOTOCICLETA' | 'ASIENTO';
}

export const ServiceOrdersView: React.FC<ServiceOrdersViewProps> = ({ mode = 'ALL' }) => {
  const isLockedMechanic = mode === 'MOTOCICLETA';
  const isLockedUpholstery = mode === 'ASIENTO';
  const lockedEntryType: ServiceOrderEntryType | null = isLockedMechanic
    ? 'MOTOCICLETA'
    : isLockedUpholstery
    ? 'ASIENTO'
    : null;

  const {
    serviceOrders,
    createServiceOrder,
    updateServiceOrderStatus,
    updateServiceOrder,
    recordServiceOrderPayment,
    updateServiceOrderPayment,
    reverseTechnicianDirectCollection,
    deleteServiceOrderPayment,
    deleteServiceOrder,
    products,
    addProduct,
    updateProduct,
    customers,
    addCustomer,
    upsertCustomerMotorcycle,
    deleteCustomerMotorcycle,
    technicians,
    addTechnician,
    updateTechnician,
    treasuryAccounts,
    settings,
    updateSettings,
    setWhatsappModalData,
    fichasForros,
  } = useApp();

  const [activeWorkshopTab, setActiveWorkshopTab] = useState<'orders' | 'motorcycles'>('orders');
  const [activeUpholsteryTab, setActiveUpholsteryTab] = useState<
    'asientos' | 'forros' | 'escandallo'
  >('asientos');
  const [forroCreateSignal, setForroCreateSignal] = useState(0);
  const [historyModalPlate, setHistoryModalPlate] = useState<string | null>(null);
  const [editingMotoFromHistory, setEditingMotoFromHistory] =
    useState<UnifiedMotorcycleRecord | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [entryTypeFilter, setEntryTypeFilter] = useState<'all' | ServiceOrderEntryType>('all');
  const [quickOrderFilter, setQuickOrderFilter] = useState<'all' | 'workshop' | 'quick'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | ServiceOrderPaymentStatus>('all');
  const [warrantyOnlyFilter, setWarrantyOnlyFilter] = useState(false);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isQuickOrderModalOpen, setIsQuickOrderModalOpen] = useState(false);
  const [quickOrderError, setQuickOrderError] = useState<string | null>(null);
  const [showQuickPartsPicker, setShowQuickPartsPicker] = useState(false);
  const [quickCustomerMode, setQuickCustomerMode] = useState<'walkin' | 'existing'>('walkin');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    src: string;
    title: string;
    subtitle?: string;
  } | null>(null);
  const [quickPhotoLinkEditor, setQuickPhotoLinkEditor] = useState<{
    orderId: string;
    field: 'seatIntakePhoto' | 'seatDeliveryPhoto';
    url: string;
    error?: string;
  } | null>(null);
  const [uploadingPhotoSlot, setUploadingPhotoSlot] = useState<{
    orderId: string;
    field: 'seatIntakePhoto' | 'seatDeliveryPhoto';
  } | null>(null);

  // Payment / Abono Modal State
  const [paymentModalOrderId, setPaymentModalOrderId] = useState<string | null>(null);
  const [paymentModalMode, setPaymentModalMode] = useState<'ABONO' | 'PAGADO' | 'TECNICO'>('ABONO');
  const [paymentCurrencyMode, setPaymentCurrencyMode] = useState<PaymentCurrencyMode>('USD');
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Dólares Efectivo (USD)');
  const [paymentPagoMovilAccount, setPaymentPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [paymentSyncTreasury, setPaymentSyncTreasury] = useState<boolean>(true);
  const [paymentModalError, setPaymentModalError] = useState<string | null>(null);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);
  const [editingDirectPaymentId, setEditingDirectPaymentId] = useState<string | null>(null);
  const [editingRegularPaymentId, setEditingRegularPaymentId] = useState<string | null>(null);
  const [editOpCurrencyMode, setEditOpCurrencyMode] = useState<PaymentCurrencyMode>('USD');
  const [editOpAmount, setEditOpAmount] = useState<string>('');
  const [editOpRate, setEditOpRate] = useState<string>('');
  const [editOpMethod, setEditOpMethod] = useState<PaymentMethod>('Dólares Efectivo (USD)');
  const [editOpPagoMovilAccount, setEditOpPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [editOpTreasuryAccountId, setEditOpTreasuryAccountId] = useState<string>('');
  const [editOpDate, setEditOpDate] = useState<string>('');
  const [editOpConcept, setEditOpConcept] = useState<ServiceOrderPaymentConcept | ''>('');
  const [editOpReference, setEditOpReference] = useState<string>('');
  const [editOpNotes, setEditOpNotes] = useState<string>('');
  const [editOpSyncTreasury, setEditOpSyncTreasury] = useState<boolean>(true);
  const [editOpError, setEditOpError] = useState<string | null>(null);
  const [reversingDirectPaymentId, setReversingDirectPaymentId] = useState<string | null>(null);
  const [reverseDirectReason, setReverseDirectReason] = useState<string>('');
  const [reverseDirectError, setReverseDirectError] = useState<string | null>(null);

  const rate = settings.bcvRate;

  // Quick Pre-save / Edit Technician Modal State
  const [isTechModalOpen, setIsTechModalOpen] = useState(false);
  const [editingTechRecord, setEditingTechRecord] = useState<Technician | null>(null);
  const [techModalTarget, setTechModalTarget] = useState<
    | { kind: 'create-order' }
    | { kind: 'edit-order' }
    | { kind: 'quick-order' }
    | { kind: 'create-service-adder' }
    | { kind: 'edit-service-adder' }
    | { kind: 'create-service-row'; index: number }
    | { kind: 'edit-service-row'; index: number }
  >({ kind: 'create-order' });
  const [techModalError, setTechModalError] = useState<string | null>(null);
  const [techForm, setTechForm] = useState({
    name: '',
    phone: '',
    documentId: '',
    specialty: 'Mecánica General',
    commissionRate: 50,
    notes: '',
  });

  const initialQuickOrderForm = {
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerDocument: '',
    customerCity: '',
    customerAddress: '',
    motoRef: '',
    plate: '',
    serviceType: 'Mecánica General' as WorkshopServiceType,
    workDescription: '',
    laborCost: '',
    selectedParts: [] as SaleItem[],
    assignedTechnician: '',
    assignedTechnicianId: '',
    assignedTechnicianPhone: '',
    status: 'ENTREGADA' as ServiceOrderStatus,
    paymentMode: 'PAGADO' as 'PAGADO' | 'PENDIENTE',
    paymentMethod: 'Dólares Efectivo (USD)' as PaymentMethod,
    pagoMovilAccount: 'BANESCO_PERSONAL' as PagoMovilAccountOption,
    paymentReference: '',
    syncToTreasury: true,
    notes: '',
  };

  const [quickOrderForm, setQuickOrderForm] = useState(initialQuickOrderForm);

  const QUICK_EXPRESS_PRESETS: Array<{ name: string; cost: number; serviceType: WorkshopServiceType }> = [
    { name: 'Cambio de Aceite', cost: 5, serviceType: 'Mantenimiento Preventivo' },
    { name: 'Tensar y Lubricar Cadena', cost: 3, serviceType: 'Mantenimiento Preventivo' },
    { name: 'Cambio de Bujía', cost: 3, serviceType: 'Mecánica General' },
    { name: 'Cambio de Guaya (Clutch / Acelerador)', cost: 6, serviceType: 'Mecánica General' },
    { name: 'Ajuste / Graduación de Frenos', cost: 5, serviceType: 'Frenos y Suspensión' },
    { name: 'Cambio de Bombillo / Revisión Eléctrica Rápida', cost: 4, serviceType: 'Sistema Eléctrico' },
    { name: 'Cambio de Pastillas / Bandas de Freno', cost: 8, serviceType: 'Frenos y Suspensión' },
    { name: 'Montaje Rápido de Repuesto', cost: 5, serviceType: 'Mecánica General' },
  ];

  // New Order Form state (Venezuela)
  const initialOrderForm = {
    entryType: 'MOTOCICLETA' as ServiceOrderEntryType,
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerDocument: '',
    customerCity: '',
    customerAddress: '',
    motorcycleId: '',
    plate: '',
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    color: '',
    mileage: 0,
    serialChassis: '',
    serialEngine: '',
    fuelLevel: '1/2' as FuelLevel,
    isWarranty: false,
    warrantyOriginalOrderNumber: '',
    warrantyNotes: '',
    serviceType: 'Mecánica General' as WorkshopServiceType,
    reportedIssue: '',
    diagnosis: '',
    seatIntakePhoto: '',
    seatDeliveryPhoto: '',
    assignedTechnician: '',
    assignedTechnicianId: '',
    assignedTechnicianPhone: '',
    estimatedDelivery: 'Hoy 6:00 PM',
    laborCostUSD: 15,
    selectedParts: [] as SaleItem[],
    servicesList: [] as ServiceItem[],
    notifyTechnicianOnCreate: true,
    initialPaymentMode: 'PENDIENTE' as ServiceOrderPaymentStatus,
    initialPaymentCurrency: 'USD' as PaymentCurrencyMode,
    initialPaymentAmount: '' as string,
    initialPaymentMethod: 'Dólares Efectivo (USD)' as PaymentMethod,
    initialPaymentPagoMovilAccount: 'BANESCO_PERSONAL' as PagoMovilAccountOption,
    initialPaymentReference: '',
    initialPaymentNotes: '',
    initialPaymentSyncTreasury: true,
    coverLabor: { ...EMPTY_SEAT_COVER_LABOR_DRAFT } as SeatCoverLaborDraft,
  };

  const [orderForm, setOrderForm] = useState(initialOrderForm);
  const [newCustomerMode, setNewCustomerMode] = useState<'existing' | 'new'>('existing');
  const [newOrderError, setNewOrderError] = useState<string | null>(null);

  // Edit Order Modal & Form State
  const [editingOrder, setEditingOrder] = useState<ServiceOrder | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editSuccessMessage, setEditSuccessMessage] = useState<string | null>(null);
  const [editCustomerMode, setEditCustomerMode] = useState<'existing' | 'new'>('existing');
  const [editOrderError, setEditOrderError] = useState<string | null>(null);

  const [editForm, setEditForm] = useState({
    id: '',
    orderNumber: '',
    entryType: 'MOTOCICLETA' as ServiceOrderEntryType,
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerDocument: '',
    customerCity: '',
    customerAddress: '',
    plate: '',
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    color: '',
    mileage: 0,
    fuelLevel: '1/2' as FuelLevel,
    isWarranty: false,
    warrantyOriginalOrderNumber: '',
    warrantyNotes: '',
    serviceType: 'Mecánica General' as WorkshopServiceType,
    reportedIssue: '',
    diagnosis: '',
    seatIntakePhoto: '',
    seatDeliveryPhoto: '',
    assignedTechnician: '',
    assignedTechnicianId: '',
    assignedTechnicianPhone: '',
    estimatedDelivery: '',
    status: 'CREADA' as ServiceOrderStatus,
    notes: '',
    selectedParts: [] as SaleItem[],
    servicesList: [] as ServiceItem[],
    laborCost: 0,
    coverLabor: { ...EMPTY_SEAT_COVER_LABOR_DRAFT } as SeatCoverLaborDraft,
  });

  // New Order Services controls
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceCost, setNewServiceCost] = useState<string>('');
  const [newServiceTech, setNewServiceTech] = useState('');
  const [newServiceTechId, setNewServiceTechId] = useState('');
  const [newServiceSavePreset, setNewServiceSavePreset] = useState(false);
  const [newServiceIsExternal, setNewServiceIsExternal] = useState(false);
  const [newServiceExternalProvider, setNewServiceExternalProvider] = useState('');
  const [newServicePaymentReceiverType, setNewServicePaymentReceiverType] =
    useState<ExternalServicePaymentReceiverType>('PROVEEDOR_EXTERNO');
  const [newServicePaymentReceiverName, setNewServicePaymentReceiverName] = useState('');

  // Edit Services controls
  const [editServiceName, setEditServiceName] = useState('');
  const [editServiceCost, setEditServiceCost] = useState<string>('');
  const [editServiceTech, setEditServiceTech] = useState('');
  const [editServiceTechId, setEditServiceTechId] = useState('');
  const [editServiceSavePreset, setEditServiceSavePreset] = useState(false);
  const [editServiceIsExternal, setEditServiceIsExternal] = useState(false);
  const [editServiceExternalProvider, setEditServiceExternalProvider] = useState('');
  const [editServicePaymentReceiverType, setEditServicePaymentReceiverType] =
    useState<ExternalServicePaymentReceiverType>('PROVEEDOR_EXTERNO');
  const [editServicePaymentReceiverName, setEditServicePaymentReceiverName] = useState('');

  // Built-in presets for Seat / Upholstery orders
  const SEAT_SERVICE_PRESETS: Array<{ name: string; cost: number }> = [
    { name: 'Tapicería Completa de Asiento (Cuero Antiresbalante)', cost: 30 },
    { name: 'Cambio / Relleno de Espuma de Asiento', cost: 15 },
    { name: 'Instalación de Forro de Asiento', cost: 15 },
    { name: 'Costura Personalizada / Bordado', cost: 10 },
    { name: 'Reparación de Base / Carcasa de Asiento', cost: 12 },
    { name: 'Rebaje o Modificación Ergonómica de Asiento', cost: 18 },
  ];

  // Presets of common workshop services in Venezuela
  const WORKSHOP_SERVICE_PRESETS: Array<{ name: string; cost: number }> = [
    { name: 'Cambio de Aceite y Filtro', cost: 5 },
    { name: 'Sincronización y Limpieza de Carburador', cost: 15 },
    { name: 'Mantenimiento y Graduación de Frenos', cost: 10 },
    { name: 'Tapicería de Asiento (Cuero Antiresbalante)', cost: 30 },
    { name: 'Revisión y Reparación Sistema Eléctrico', cost: 15 },
    { name: 'Cambio de Banda / Pastillas de Freno', cost: 8 },
    { name: 'Mantenimiento Preventivo General', cost: 25 },
    { name: 'Bajada y Armado de Motor Completo', cost: 50 },
    { name: 'Cambio de Kit de Arrastre (Cadena/Corona/Piñón)', cost: 10 },
    { name: 'Cambio de Guayas de Embrague / Acelerador', cost: 6 },
  ];

  const customServicePresets: WorkshopServicePreset[] = useMemo(
    () => (Array.isArray(settings.customWorkshopServicePresets) ? settings.customWorkshopServicePresets : []),
    [settings.customWorkshopServicePresets]
  );

  const handleSaveWorkshopServicePreset = (
    name: string,
    cost: number,
    scope: 'GENERAL' | 'ASIENTO'
  ) => {
    const cleanName = name.trim();
    if (!cleanName || cost <= 0) return;
    const norm = normalizeText(cleanName);
    const existing = customServicePresets.find(
      (p) => normalizeText(p.name) === norm && (p.scope || 'GENERAL') === scope
    );
    const nextList: WorkshopServicePreset[] = existing
      ? customServicePresets.map((p) => (p.id === existing.id ? { ...p, name: cleanName, cost } : p))
      : [
          ...customServicePresets,
          {
            id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            cost,
            scope,
          },
        ];
    updateSettings({ customWorkshopServicePresets: nextList }).catch((err) =>
      console.warn('Error guardando servicio preguardado:', err)
    );
  };

  const handleDeleteWorkshopServicePreset = (presetId: string) => {
    const nextList = customServicePresets.filter((p) => p.id !== presetId);
    updateSettings({ customWorkshopServicePresets: nextList }).catch((err) =>
      console.warn('Error eliminando servicio preguardado:', err)
    );
  };

  const getPresetsForEntryType = (entryType: ServiceOrderEntryType) => {
    const isSeat = entryType === 'ASIENTO';
    const basePresets = isSeat ? SEAT_SERVICE_PRESETS : WORKSHOP_SERVICE_PRESETS;
    const scopedCustom = customServicePresets.filter((p) =>
      isSeat ? p.scope === 'ASIENTO' || !p.scope : p.scope !== 'ASIENTO'
    );
    const otherCustom = customServicePresets.filter((p) => !scopedCustom.includes(p));
    return {
      customPresets: [...scopedCustom, ...otherCustom],
      builtInPresets: basePresets,
    };
  };

  const serviceTypes: WorkshopServiceType[] = [
    'Mecánica General',
    'Tapicería y Asientos',
    'Mantenimiento Preventivo',
    'Sistema Eléctrico',
    'Frenos y Suspensión',
    'Personalización y Modificación',
  ];

  const mechanicServiceTypes: WorkshopServiceType[] = serviceTypes.filter(
    (t) => t !== 'Tapicería y Asientos'
  );

  const scopedServiceOrders = useMemo(() => {
    if (isLockedMechanic) {
      return serviceOrders.filter((order) => !isSeatUpholsteryOrder(order));
    }
    if (isLockedUpholstery) {
      return serviceOrders.filter((order) => isSeatUpholsteryOrder(order));
    }
    return serviceOrders;
  }, [serviceOrders, isLockedMechanic, isLockedUpholstery]);

  const seatOnlyOrdersCount = useMemo(
    () => scopedServiceOrders.filter((order) => !isSeatCoverOrder(order)).length,
    [scopedServiceOrders]
  );

  const coverOnlyOrdersCount = useMemo(
    () => scopedServiceOrders.filter((order) => isSeatCoverOrder(order)).length,
    [scopedServiceOrders]
  );

  const filteredOrders = useMemo(() => {
    return scopedServiceOrders.filter((order) => {
      if (isLockedUpholstery && isSeatCoverOrder(order)) return false;
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!isLockedUpholstery && typeFilter !== 'all' && order.serviceType !== typeFilter) return false;
      const orderEntryType: ServiceOrderEntryType = isSeatCoverOrder(order)
        ? 'FORRO'
        : isSeatUpholsteryOrder(order)
        ? 'ASIENTO'
        : 'MOTOCICLETA';
      if (!lockedEntryType && entryTypeFilter !== 'all' && orderEntryType !== entryTypeFilter) return false;
      if (!isLockedUpholstery && quickOrderFilter !== 'all') {
        const isQuick = Boolean(order.isQuickOrder);
        if (quickOrderFilter === 'quick' && !isQuick) return false;
        if (quickOrderFilter === 'workshop' && isQuick) return false;
      }
      if (paymentFilter !== 'all') {
        const paySummary = getServiceOrderPaymentSummary(order, rate);
        if (paySummary.paymentStatus !== paymentFilter) return false;
      }
      if (warrantyOnlyFilter && !order.isWarranty) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.includes(q) ||
          order.motorcycle.plate.toLowerCase().includes(q) ||
          order.motorcycle.brand.toLowerCase().includes(q) ||
          order.motorcycle.model.toLowerCase().includes(q) ||
          order.reportedIssue.toLowerCase().includes(q) ||
          (order.assignedTechnician || '').toLowerCase().includes(q) ||
          (order.warrantyOriginalOrderNumber || '').toLowerCase().includes(q) ||
          (order.warrantyNotes || '').toLowerCase().includes(q) ||
          (order.isWarranty && ('garantia'.includes(q) || 'garantía'.includes(q))) ||
          (orderEntryType === 'ASIENTO' && 'asiento'.includes(q)) ||
          (order.isQuickOrder &&
            ('rapida'.includes(q) || 'rápida'.includes(q) || 'express'.includes(q) || 'fuera'.includes(q)))
        );
      }

      return true;
    });
  }, [
    scopedServiceOrders,
    statusFilter,
    typeFilter,
    entryTypeFilter,
    quickOrderFilter,
    paymentFilter,
    warrantyOnlyFilter,
    searchTerm,
    rate,
    lockedEntryType,
    isLockedUpholstery,
  ]);

  const totalWarrantyOrdersCount = useMemo(
    () => scopedServiceOrders.filter((o) => Boolean(o.isWarranty)).length,
    [scopedServiceOrders]
  );

  const previousOrdersForNewWarranty = useMemo(() => {
    const normPlate = isRealMotorcyclePlate(orderForm.plate)
      ? normalizeMotorcyclePlate(orderForm.plate)
      : '';
    const custId = orderForm.customerId.trim();
    const custNameNorm = normalizeText(orderForm.customerName);
    if (!normPlate && !custId && !custNameNorm) return [];
    return serviceOrders
      .filter((o) => {
        if (isSeatCoverOrder(o)) return false;
        const oPlate = isRealMotorcyclePlate(o.motorcycle.plate)
          ? normalizeMotorcyclePlate(o.motorcycle.plate)
          : '';
        if (normPlate && oPlate && oPlate === normPlate) return true;
        if (custId && o.customerId === custId) return true;
        if (!custId && custNameNorm.length >= 3 && normalizeText(o.customerName) === custNameNorm) {
          return true;
        }
        return false;
      })
      .slice(0, 12);
  }, [serviceOrders, orderForm.plate, orderForm.customerId, orderForm.customerName]);

  const previousOrdersForEditWarranty = useMemo(() => {
    const normPlate = isRealMotorcyclePlate(editForm.plate)
      ? normalizeMotorcyclePlate(editForm.plate)
      : '';
    const custId = editForm.customerId.trim();
    const custNameNorm = normalizeText(editForm.customerName);
    if (!normPlate && !custId && !custNameNorm) return [];
    return serviceOrders
      .filter((o) => {
        if (o.id === editForm.id || isSeatCoverOrder(o)) return false;
        const oPlate = isRealMotorcyclePlate(o.motorcycle.plate)
          ? normalizeMotorcyclePlate(o.motorcycle.plate)
          : '';
        if (normPlate && oPlate && oPlate === normPlate) return true;
        if (custId && o.customerId === custId) return true;
        if (!custId && custNameNorm.length >= 3 && normalizeText(o.customerName) === custNameNorm) {
          return true;
        }
        return false;
      })
      .slice(0, 12);
  }, [serviceOrders, editForm.id, editForm.plate, editForm.customerId, editForm.customerName]);

  const paymentOverview = useMemo(() => {
    let pendingCount = 0;
    let abonoCount = 0;
    let paidCount = 0;
    let totalRemainingUSD = 0;
    let totalCollectedUSD = 0;
    filteredOrders.forEach((order) => {
      const summary = getServiceOrderPaymentSummary(order, rate);
      if (summary.paymentStatus === 'PAGADO') {
        paidCount += 1;
      } else if (summary.paymentStatus === 'ABONO') {
        abonoCount += 1;
      } else {
        pendingCount += 1;
      }
      totalRemainingUSD += summary.remainingUSD;
      totalCollectedUSD += summary.paidUSD;
    });
    return {
      pendingCount,
      abonoCount,
      paidCount,
      totalRemainingUSD: Math.round(totalRemainingUSD * 100) / 100,
      totalCollectedUSD: Math.round(totalCollectedUSD * 100) / 100,
    };
  }, [filteredOrders, rate]);

  const paymentModalOrder = useMemo(
    () => (paymentModalOrderId ? serviceOrders.find((o) => o.id === paymentModalOrderId) || null : null),
    [paymentModalOrderId, serviceOrders]
  );

  // Unified registry of motorcycles (saved on customers + historical workshop orders)
  const unifiedMotorcycles = useMemo(
    () => buildUnifiedMotorcycleRecords(customers, serviceOrders),
    [customers, serviceOrders]
  );

  const motorcycleByNormPlate = useMemo(() => {
    const map = new Map<string, UnifiedMotorcycleRecord>();
    unifiedMotorcycles.forEach((rec) => map.set(rec.normPlate, rec));
    return map;
  }, [unifiedMotorcycles]);

  const historyModalRecord = useMemo(
    () => (historyModalPlate ? motorcycleByNormPlate.get(historyModalPlate) || null : null),
    [historyModalPlate, motorcycleByNormPlate]
  );

  const selectedCustomerMotorcycles = useMemo(() => {
    if (!orderForm.customerId) return [] as UnifiedMotorcycleRecord[];
    return unifiedMotorcycles.filter((rec) => rec.customerId === orderForm.customerId);
  }, [orderForm.customerId, unifiedMotorcycles]);

  const plateMatchRecord = useMemo(() => {
    if (orderForm.entryType === 'ASIENTO' || !isRealMotorcyclePlate(orderForm.plate)) return null;
    const norm = normalizeMotorcyclePlate(orderForm.plate);
    return motorcycleByNormPlate.get(norm) || null;
  }, [orderForm.entryType, orderForm.plate, motorcycleByNormPlate]);

  const handleOpenPaymentModal = (order: ServiceOrder, defaultMode: 'ABONO' | 'PAGADO' = 'ABONO') => {
    const summary = getServiceOrderPaymentSummary(order, rate);
    setPaymentModalOrderId(order.id);
    setPaymentModalMode(defaultMode);
    setPaymentCurrencyMode('USD');
    setPaymentMethod('Dólares Efectivo (USD)');
    setPaymentPagoMovilAccount('BANESCO_PERSONAL');
    setPaymentAmountInput(
      defaultMode === 'PAGADO'
        ? summary.remainingUSD > 0
          ? summary.remainingUSD.toFixed(2)
          : ''
        : ''
    );
    setPaymentReference('');
    setPaymentNotes('');
    setPaymentSyncTreasury(true);
    setPaymentModalError(null);
    setConfirmDeletePaymentId(null);
    setEditingDirectPaymentId(null);
    setEditingRegularPaymentId(null);
    setEditOpError(null);
    setReversingDirectPaymentId(null);
    setReverseDirectReason('');
    setReverseDirectError(null);
  };

  const handleSubmitOrderPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    setPaymentModalError(null);

    const summary = getServiceOrderPaymentSummary(paymentModalOrder, rate);
    const isFull = paymentModalMode === 'PAGADO';
    const rawVal = parseFloat(paymentAmountInput) || 0;

    let amountUSD = 0;
    let amountBs = 0;

    if (isFull) {
      if (summary.remainingUSD > 0.009) {
        if (paymentCurrencyMode === 'BS') {
          amountBs = rawVal > 0 ? Math.round(rawVal * 100) / 100 : summary.remainingBs;
          amountUSD =
            rawVal > 0
              ? Math.round((amountBs / (rate || 1)) * 100) / 100
              : summary.remainingUSD;
        } else {
          amountUSD = rawVal > 0 ? Math.round(rawVal * 100) / 100 : summary.remainingUSD;
          amountBs = Math.round(amountUSD * rate * 100) / 100;
        }
      } else {
        amountUSD = 0;
        amountBs = 0;
      }
    } else {
      if (rawVal <= 0) {
        setPaymentModalError(
          paymentCurrencyMode === 'BS'
            ? 'Ingresa el monto del abono en Bolívares mayor a 0.'
            : 'Ingresa el monto del abono en USD mayor a 0.'
        );
        return;
      }
      if (paymentCurrencyMode === 'BS') {
        amountBs = Math.round(rawVal * 100) / 100;
        amountUSD = Math.round((amountBs / (rate || 1)) * 100) / 100;
      } else {
        amountUSD = Math.round(rawVal * 100) / 100;
        amountBs = Math.round(amountUSD * rate * 100) / 100;
      }
    }

    const res = recordServiceOrderPayment(paymentModalOrder.id, {
      amountUSD,
      amountBs,
      currencyMode: paymentCurrencyMode,
      paymentMethod,
      pagoMovilAccount: paymentMethod === 'Pago Móvil' ? paymentPagoMovilAccount : undefined,
      reference: paymentReference.trim() || undefined,
      notes: paymentNotes.trim() || undefined,
      syncToTreasury: paymentSyncTreasury,
      markAsFullPayment: isFull,
    });

    if (res) {
      const nextSummary = getServiceOrderPaymentSummary(res.updatedOrder, rate);
      setPaymentAmountInput('');
      setPaymentReference('');
      setPaymentNotes('');
      setPaymentModalError(null);
      setEditSuccessMessage(
        nextSummary.paymentStatus === 'PAGADO'
          ? `¡Orden #${res.updatedOrder.orderNumber} marcada como PAGADA EN SU TOTALIDAD!`
          : `¡Abono de ${formatUSD(amountUSD)} (${formatBs(amountBs)}) registrado en la orden #${res.updatedOrder.orderNumber}!`
      );
      setTimeout(() => setEditSuccessMessage(null), 4500);
      if (nextSummary.paymentStatus === 'PAGADO') {
        setPaymentModalOrderId(null);
      }
    }
  };

  const handleDeleteOrderPayment = (orderId: string, paymentId: string) => {
    const updated = deleteServiceOrderPayment(orderId, paymentId);
    setConfirmDeletePaymentId(null);
    if (editingRegularPaymentId === paymentId) {
      setEditingRegularPaymentId(null);
      setEditOpError(null);
    }
    if (updated) {
      setEditSuccessMessage(`Pago eliminado de la orden #${updated.orderNumber}.`);
      setTimeout(() => setEditSuccessMessage(null), 4000);
    }
  };

  const toVenezuelaYmdSafe = (iso?: string): string => {
    try {
      const d = iso ? new Date(iso) : new Date();
      if (Number.isNaN(d.getTime())) return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date());
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(d);
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  const findOrderMatchingAccountId = (
    method: PaymentMethod,
    pmAcc?: PagoMovilAccountOption
  ): string => {
    const biz = treasuryAccounts.filter((a) => !a.isPersonalAccount);
    if (method === 'Pago Móvil') {
      if (pmAcc === 'PROVINCIAL') return biz.find((a) => /provincial/i.test(a.name))?.id || '';
      if (pmAcc === 'BANESCO_SMCC')
        return biz.find((a) => /smcc|4333/i.test(`${a.name} ${a.accountNumber || ''}`))?.id || '';
      return biz.find((a) => /banesco\s*personal/i.test(a.name))?.id || '';
    }
    if (method === 'Efectivo Bs')
      return biz.find((a) => a.currency === 'BS' && a.group === 'EFECTIVO')?.id || '';
    if (method === 'Dólares Efectivo (USD)')
      return biz.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO')?.id || '';
    if (method === 'Binance Pay (USDT)')
      return biz.find((a) => a.currency === 'USDT' || /binance/i.test(a.name))?.id || '';
    return biz.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL')?.id || '';
  };

  const handleStartEditRegularPayment = (pay: ServiceOrderPaymentRecord) => {
    const pRate = pay.bcvRate && pay.bcvRate > 0 ? pay.bcvRate : rate || 1;
    const isBs = pay.currencyMode === 'BS' || (!pay.currencyMode && isBsPaymentMethod(pay.paymentMethod));
    const pBs = Number(pay.amountBs) > 0 ? Number(pay.amountBs) : Number(pay.amountUSD) * pRate;
    const pmAcc: PagoMovilAccountOption =
      pay.pagoMovilAccount ||
      (/provincial/i.test(pay.treasuryAccountName || '')
        ? 'PROVINCIAL'
        : /smcc|4333/i.test(pay.treasuryAccountName || '')
          ? 'BANESCO_SMCC'
          : 'BANESCO_PERSONAL');
    const matchedAccId =
      (pay.treasuryAccountId &&
        treasuryAccounts.some((a) => a.id === pay.treasuryAccountId) &&
        pay.treasuryAccountId) ||
      findOrderMatchingAccountId(pay.paymentMethod, pmAcc);

    setEditingDirectPaymentId(null);
    setConfirmDeletePaymentId(null);
    setEditingRegularPaymentId(pay.id);
    setEditOpCurrencyMode(isBs ? 'BS' : 'USD');
    setEditOpAmount((isBs ? pBs : Number(pay.amountUSD) || 0).toFixed(2));
    setEditOpRate(pRate.toFixed(2));
    setEditOpMethod(pay.paymentMethod || 'Dólares Efectivo (USD)');
    setEditOpPagoMovilAccount(pmAcc);
    setEditOpTreasuryAccountId(matchedAccId);
    setEditOpDate(toVenezuelaYmdSafe(pay.date));
    setEditOpConcept(pay.paymentConcept || '');
    setEditOpReference(pay.reference || '');
    setEditOpNotes(pay.notes || '');
    setEditOpSyncTreasury(Boolean(pay.treasuryMovementId));
    setEditOpError(null);
  };

  const handleCancelEditRegularPayment = () => {
    setEditingRegularPaymentId(null);
    setEditOpError(null);
  };

  const handleSaveEditRegularPayment = (order: ServiceOrder, pay: ServiceOrderPaymentRecord) => {
    const parsedAmt = parseFloat(editOpAmount);
    const parsedRate = parseFloat(editOpRate);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setEditOpError(
        editOpCurrencyMode === 'BS'
          ? 'Ingresa un monto en Bolívares mayor a 0.'
          : 'Ingresa un monto en USD mayor a 0.'
      );
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setEditOpError('Ingresa una tasa BCV válida mayor a 0.');
      return;
    }
    if (!editOpDate || !/^\d{4}-\d{2}-\d{2}$/.test(editOpDate)) {
      setEditOpError('Selecciona una fecha válida para el abono.');
      return;
    }

    const cleanRate = Math.round(parsedRate * 100) / 100;
    const amountBs =
      editOpCurrencyMode === 'BS'
        ? Math.round(parsedAmt * 100) / 100
        : Math.round(parsedAmt * cleanRate * 100) / 100;
    const amountUSD =
      editOpCurrencyMode === 'BS'
        ? Math.round((amountBs / cleanRate) * 100) / 100
        : Math.round(parsedAmt * 100) / 100;

    const res = updateServiceOrderPayment(order.id, pay.id, {
      amountUSD,
      amountBs,
      currencyMode: editOpCurrencyMode,
      bcvRate: cleanRate,
      paymentMethod: editOpMethod,
      pagoMovilAccount: editOpMethod === 'Pago Móvil' ? editOpPagoMovilAccount : undefined,
      explicitTreasuryAccountId: editOpTreasuryAccountId || undefined,
      date: editOpDate,
      paymentConcept: editOpConcept ? editOpConcept : undefined,
      reference: editOpReference.trim() || undefined,
      notes: editOpNotes.trim() || undefined,
      syncToTreasury: editOpSyncTreasury,
    });

    if (!res) {
      setEditOpError('No se pudo actualizar el abono. Verifica los datos e intenta de nuevo.');
      return;
    }

    setEditingRegularPaymentId(null);
    setEditOpError(null);
    setEditSuccessMessage(
      editOpCurrencyMode === 'BS'
        ? `Abono actualizado a ${formatBs(amountBs)} (Equiv. ${formatUSD(amountUSD)}) en la orden #${res.updatedOrder.orderNumber}.`
        : `Abono actualizado a ${formatUSD(amountUSD)} (${formatBs(amountBs)}) en la orden #${res.updatedOrder.orderNumber}.`
    );
    setTimeout(() => setEditSuccessMessage(null), 4500);
  };

  const handleQuickUploadSeatPhoto = async (
    order: ServiceOrder,
    field: 'seatIntakePhoto' | 'seatDeliveryPhoto',
    file?: File
  ) => {
    if (!file || !file.type.startsWith('image/')) return;
    setUploadingPhotoSlot({ orderId: order.id, field });
    const suffix = field === 'seatIntakePhoto' ? 'antes' : 'despues';
    const label = field === 'seatIntakePhoto' ? 'del antes' : 'del después';
    try {
      const storageUrl = await uploadImageToGoogleDrive(
        file,
        'service-orders',
        `orden_${order.orderNumber || order.id}_${suffix}`,
        1080,
        0.82
      );
      updateServiceOrder(order.id, { [field]: storageUrl });
      setEditSuccessMessage(
        `¡Foto ${label} guardada en Google Drive para la orden #${order.orderNumber}!`
      );
      setTimeout(() => setEditSuccessMessage(null), 4000);
    } catch (err: any) {
      console.warn(`Error subiendo foto ${label} del asiento:`, err);
      setEditSuccessMessage(
        err?.message || `Conecta tu Google Drive para subir la foto ${label}.`
      );
      setTimeout(() => setEditSuccessMessage(null), 5000);
    } finally {
      setUploadingPhotoSlot((prev) =>
        prev && prev.orderId === order.id && prev.field === field ? null : prev
      );
    }
  };

  const handleQuickSavePhotoLink = (order: ServiceOrder) => {
    if (!quickPhotoLinkEditor || quickPhotoLinkEditor.orderId !== order.id) return;
    const raw = extractFirstHttpUrl(quickPhotoLinkEditor.url);
    if (!raw) {
      setQuickPhotoLinkEditor((prev) =>
        prev ? { ...prev, error: 'Pega un enlace de Google Drive o URL de imagen.' } : null
      );
      return;
    }
    if (!/^https?:\/\//i.test(raw)) {
      setQuickPhotoLinkEditor((prev) =>
        prev ? { ...prev, error: 'El enlace debe comenzar con https:// o http://' } : null
      );
      return;
    }
    if (isGoogleDriveFolderUrl(raw)) {
      setQuickPhotoLinkEditor((prev) =>
        prev
          ? {
              ...prev,
              error:
                'Ese enlace es de una carpeta de Drive, no de una foto. Abre la imagen y copia el enlace del archivo.',
            }
          : null
      );
      return;
    }
    const normalized = normalizeImageUrl(raw);
    updateServiceOrder(order.id, { [quickPhotoLinkEditor.field]: normalized });
    const labelText =
      quickPhotoLinkEditor.field === 'seatIntakePhoto'
        ? 'foto del Antes (recibo)'
        : 'foto del Después (entrega)';
    setQuickPhotoLinkEditor(null);
    setEditSuccessMessage(`¡Enlace de ${labelText} guardado en la orden #${order.orderNumber}!`);
    setTimeout(() => setEditSuccessMessage(null), 4000);
  };

  const handleUpdateStatus = (order: ServiceOrder, newStatus: ServiceOrderStatus) => {
    const updated = updateServiceOrderStatus(order.id, newStatus);
    if (updated) {
      const isCulminada = newStatus === 'CULMINADA';
      if (isCulminada) {
        downloadServiceOrderPDF(updated, settings, products).catch((err) =>
          console.warn('Error generando factura PDF de orden culminada:', err)
        );
      }

      const { message, url } = buildServiceStatusWhatsAppMessage(updated, settings);
      setWhatsappModalData({
        title: isCulminada
          ? `Orden #${updated.orderNumber} Culminada · Factura PDF lista`
          : `Notificación WhatsApp #${updated.orderNumber}`,
        message,
        url,
        phone: updated.customerPhone,
        recipientName: updated.customerName,
        ...(isCulminada || newStatus === 'ENTREGADA' ? { serviceOrder: updated } : {}),
      });
    }
  };

  const resolveTechnicianForOrder = (order: Pick<ServiceOrder, 'assignedTechnicianId' | 'assignedTechnician' | 'assignedTechnicianPhone'>) => {
    const byId = order.assignedTechnicianId
      ? technicians.find((t) => t.id === order.assignedTechnicianId)
      : undefined;
    if (byId) return byId;
    const rawName = (order.assignedTechnician || '').trim();
    if (rawName) {
      const byName = technicians.find((t) => normalizeText(t.name) === normalizeText(rawName));
      if (byName) return byName;
    }
    return undefined;
  };

  const handleOpenCreateTechModal = (
    target:
      | { kind: 'create-order' }
      | { kind: 'edit-order' }
      | { kind: 'quick-order' }
      | { kind: 'create-service-adder' }
      | { kind: 'edit-service-adder' }
      | { kind: 'create-service-row'; index: number }
      | { kind: 'edit-service-row'; index: number },
    prefillName?: string
  ) => {
    setTechModalTarget(target);
    setEditingTechRecord(null);
    setTechModalError(null);
    const defaultName =
      (prefillName || '').trim() ||
      (target.kind === 'create-order'
        ? orderForm.assignedTechnician.trim()
        : target.kind === 'edit-order'
        ? editForm.assignedTechnician.trim()
        : target.kind === 'quick-order'
        ? quickOrderForm.assignedTechnician.trim()
        : '');
    const isEditModalTarget =
      target.kind === 'edit-order' ||
      target.kind === 'edit-service-adder' ||
      target.kind === 'edit-service-row';
    setTechForm({
      name:
        defaultName && !technicians.some((t) => normalizeText(t.name) === normalizeText(defaultName))
          ? defaultName
          : '',
      phone: '',
      documentId: '',
      specialty:
        target.kind === 'quick-order'
          ? quickOrderForm.serviceType
          : isEditModalTarget
          ? editForm.serviceType
          : orderForm.serviceType,
      commissionRate: 50,
      notes: '',
    });
    setIsTechModalOpen(true);
  };

  const handleOpenEditTechModal = (tech: Technician, targetForm: 'create' | 'edit' | 'quick') => {
    setTechModalTarget({
      kind:
        targetForm === 'create'
          ? 'create-order'
          : targetForm === 'quick'
          ? 'quick-order'
          : 'edit-order',
    });
    setEditingTechRecord(tech);
    setTechModalError(null);
    setTechForm({
      name: tech.name,
      phone: tech.phone || '',
      documentId: tech.documentId || '',
      specialty: tech.specialty || 'Mecánica General',
      commissionRate: tech.commissionRate,
      notes: tech.notes || '',
    });
    setIsTechModalOpen(true);
  };

  const handleSaveQuickTech = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = techForm.name.trim();
    const cleanPhone = techForm.phone.trim();
    if (!cleanName) {
      setTechModalError('Ingresa el nombre completo del técnico.');
      return;
    }
    if (!hasValidWhatsAppPhone(cleanPhone)) {
      setTechModalError('Ingresa un teléfono WhatsApp válido para notificarle al técnico.');
      return;
    }
    const rateVal = Math.max(0, Math.min(100, Number(techForm.commissionRate) || 0));

    let savedTech: Technician;
    if (editingTechRecord) {
      updateTechnician(editingTechRecord.id, {
        name: cleanName,
        phone: cleanPhone,
        documentId: techForm.documentId.trim() || undefined,
        specialty: techForm.specialty.trim() || 'Mecánica General',
        commissionRate: rateVal,
        notes: techForm.notes.trim() || undefined,
      });
      savedTech = {
        ...editingTechRecord,
        name: cleanName,
        phone: cleanPhone,
        documentId: techForm.documentId.trim() || undefined,
        specialty: techForm.specialty.trim() || 'Mecánica General',
        commissionRate: rateVal,
        notes: techForm.notes.trim() || undefined,
      };
    } else {
      savedTech = addTechnician({
        name: cleanName,
        phone: cleanPhone,
        documentId: techForm.documentId.trim() || undefined,
        specialty: techForm.specialty.trim() || 'Mecánica General',
        commissionRate: rateVal,
        active: true,
        notes: techForm.notes.trim() || undefined,
      });
    }

    if (techModalTarget.kind === 'create-order') {
      setOrderForm((prev) => ({
        ...prev,
        assignedTechnician: savedTech.name,
        assignedTechnicianId: savedTech.id,
        assignedTechnicianPhone: savedTech.phone,
      }));
      setNewServiceTech(savedTech.name);
      setNewServiceTechId(savedTech.id);
    } else if (techModalTarget.kind === 'edit-order') {
      setEditForm((prev) => ({
        ...prev,
        assignedTechnician: savedTech.name,
        assignedTechnicianId: savedTech.id,
        assignedTechnicianPhone: savedTech.phone,
      }));
      setEditServiceTech(savedTech.name);
      setEditServiceTechId(savedTech.id);
    } else if (techModalTarget.kind === 'quick-order') {
      setQuickOrderForm((prev) => ({
        ...prev,
        assignedTechnician: savedTech.name,
        assignedTechnicianId: savedTech.id,
        assignedTechnicianPhone: savedTech.phone,
      }));
    } else if (techModalTarget.kind === 'create-service-adder') {
      setNewServiceTech(savedTech.name);
      setNewServiceTechId(savedTech.id);
    } else if (techModalTarget.kind === 'edit-service-adder') {
      setEditServiceTech(savedTech.name);
      setEditServiceTechId(savedTech.id);
    } else if (techModalTarget.kind === 'create-service-row') {
      handleUpdateServiceTechnicianInNewOrder(techModalTarget.index, {
        id: savedTech.id,
        name: savedTech.name,
        phone: savedTech.phone,
      });
    } else if (techModalTarget.kind === 'edit-service-row') {
      handleUpdateServiceTechnicianInEdit(techModalTarget.index, {
        id: savedTech.id,
        name: savedTech.name,
        phone: savedTech.phone,
      });
    }

    setIsTechModalOpen(false);
    setEditSuccessMessage(
      editingTechRecord
        ? `Datos del técnico "${savedTech.name}" actualizados.`
        : `Técnico "${savedTech.name}" preguardado y seleccionado.`
    );
    setTimeout(() => setEditSuccessMessage(null), 4000);
  };

  const handleOpenNewOrderModal = (requestedType?: ServiceOrderEntryType) => {
    const entryType: ServiceOrderEntryType = lockedEntryType || requestedType || 'MOTOCICLETA';
    setOrderForm({
      ...initialOrderForm,
      entryType,
      serviceType: entryType === 'ASIENTO' ? 'Tapicería y Asientos' : 'Mecánica General',
      laborCostUSD: entryType === 'ASIENTO' ? 0 : 15,
      estimatedDelivery: entryType === 'ASIENTO' ? '' : 'Hoy 6:00 PM',
    });
    setNewCustomerMode(
      customers.some((c) => normalizeText(c.name) !== 'cliente mostrador') ? 'existing' : 'new'
    );
    setNewServiceName('');
    setNewServiceCost('');
    setNewServiceTech('');
    setNewServiceTechId('');
    setNewOrderError(null);
    setIsNewOrderModalOpen(true);
  };

  const handleApplyMotorcycleToOrderForm = (record: UnifiedMotorcycleRecord) => {
    const owner = record.customerId ? customers.find((c) => c.id === record.customerId) : undefined;
    setOrderForm((prev) => ({
      ...prev,
      ...(owner
        ? {
            customerId: owner.id,
            customerName: owner.name,
            customerPhone: owner.phone || '',
            customerDocument: owner.documentId || '',
            customerCity: owner.city || '',
            customerAddress: owner.address || '',
          }
        : !prev.customerName.trim() && record.customerName
        ? {
            customerId: record.customerId || '',
            customerName: record.customerName,
            customerPhone: record.customerPhone || '',
            customerDocument: record.customerDocument || '',
          }
        : {}),
      motorcycleId: record.motorcycleId || '',
      plate: record.plate,
      brand: record.brand || prev.brand,
      model: record.model || prev.model,
      year: record.year || prev.year || new Date().getFullYear(),
      color: record.color || prev.color,
      mileage: record.mileage || prev.mileage || 0,
      serialChassis: record.serialChassis || prev.serialChassis,
      serialEngine: record.serialEngine || prev.serialEngine,
    }));
    if (owner) {
      setNewCustomerMode('existing');
    }
  };

  const handleStartNewOrderForMoto = (record: UnifiedMotorcycleRecord) => {
    const owner = record.customerId ? customers.find((c) => c.id === record.customerId) : undefined;
    setActiveWorkshopTab('orders');
    setOrderForm({
      ...initialOrderForm,
      entryType: 'MOTOCICLETA',
      serviceType: 'Mecánica General',
      laborCostUSD: 15,
      estimatedDelivery: 'Hoy 6:00 PM',
      customerId: owner?.id || record.customerId || '',
      customerName: owner?.name || record.customerName || '',
      customerPhone: owner?.phone || record.customerPhone || '',
      customerDocument: owner?.documentId || record.customerDocument || '',
      customerCity: owner?.city || '',
      customerAddress: owner?.address || '',
      motorcycleId: record.motorcycleId || '',
      plate: record.plate,
      brand: record.brand || '',
      model: record.model || '',
      year: record.year || new Date().getFullYear(),
      color: record.color || '',
      mileage: record.mileage || 0,
      serialChassis: record.serialChassis || '',
      serialEngine: record.serialEngine || '',
    });
    setNewCustomerMode(owner ? 'existing' : 'new');
    setNewServiceName('');
    setNewServiceCost('');
    setNewServiceTech('');
    setNewServiceTechId('');
    setNewOrderError(null);
    setIsNewOrderModalOpen(true);
  };

  const handleOpenQuickOrderModal = () => {
    setQuickOrderForm({
      ...initialQuickOrderForm,
      customerCity: settings.city || '',
    });
    setQuickCustomerMode('walkin');
    setShowQuickPartsPicker(false);
    setQuickOrderError(null);
    setIsQuickOrderModalOpen(true);
  };

  const handleQuickOrderSelectPreset = (preset: {
    name: string;
    cost: number;
    serviceType?: WorkshopServiceType;
  }) => {
    setQuickOrderError(null);
    setQuickOrderForm((prev) => ({
      ...prev,
      workDescription: preset.name,
      laborCost: String(preset.cost),
      serviceType: preset.serviceType || prev.serviceType,
    }));
  };

  const handleQuickAddInventoryPart = (prod: Product, qty: number) => {
    setQuickOrderError(null);
    setQuickOrderForm((prev) => {
      const existingIdx = prev.selectedParts.findIndex((p) => p.productId === prod.id);
      if (existingIdx >= 0) {
        const nextParts = [...prev.selectedParts];
        const nextQty = nextParts[existingIdx].quantity + qty;
        nextParts[existingIdx] = {
          ...nextParts[existingIdx],
          quantity: nextQty,
          total: nextParts[existingIdx].unitPrice * nextQty,
        };
        return { ...prev, selectedParts: nextParts };
      }
      const item: SaleItem = {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        category: prod.category,
        imageUrl: getBestRealProductImage(prod) || undefined,
        quantity: qty,
        unitPrice: prod.salePrice,
        total: prod.salePrice * qty,
      };
      return { ...prev, selectedParts: [...prev.selectedParts, item] };
    });
  };

  const handleQuickAddCustomPart = (
    name: string,
    unitPriceUSD: number,
    qty: number,
    options?: { saveToInventory?: boolean; initialStock?: number; imageUrl?: string }
  ) => {
    setQuickOrderError(null);
    const cleanPhoto = options?.imageUrl ? normalizeImageUrl(options.imageUrl) : '';
    let item: SaleItem;
    if (options?.saveToInventory) {
      const created = addProduct({
        sku: `REP-${Date.now().toString().slice(-6)}`,
        name,
        category: 'Accesorios',
        description: 'Repuesto creado desde Orden Rápida de Taller',
        costPrice: 0,
        salePrice: unitPriceUSD,
        stock: Math.max(qty, options.initialStock || qty),
        minStock: 1,
        brand: 'Genérico',
        compatibility: quickOrderForm.motoRef.trim() || 'Universal',
        imageUrl: cleanPhoto,
        ...(cleanPhoto ? { imageUrls: [cleanPhoto] } : {}),
      });
      item = {
        productId: created.id,
        sku: created.sku,
        name: created.name,
        category: created.category,
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    } else {
      item = {
        sku: `REP-EXT-${Date.now().toString().slice(-4)}`,
        name,
        category: 'Accesorios',
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    }
    setQuickOrderForm((prev) => ({
      ...prev,
      selectedParts: [...prev.selectedParts, item],
    }));
  };

  const handleQuickUpdatePartPhoto = (index: number, imageUrl: string) => {
    const cleanUrl = normalizeImageUrl(imageUrl);
    if (!cleanUrl) return;
    const target = quickOrderForm.selectedParts[index];
    setQuickOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      if (!nextParts[index]) return prev;
      nextParts[index] = { ...nextParts[index], imageUrl: cleanUrl };
      return { ...prev, selectedParts: nextParts };
    });
    if (target?.productId) {
      const prod = products.find((p) => p.id === target.productId);
      const existing = prod
        ? getProductImages(prod, false).filter((u) => !isPresetFallbackImageUrl(u) && !isStaleViteAssetUrl(u) && u !== cleanUrl)
        : [];
      updateProduct(target.productId, { imageUrl: cleanUrl, imageUrls: [cleanUrl, ...existing].slice(0, 6) });
    }
  };

  const handleQuickUpdatePartQty = (index: number, newQty: number) => {
    if (newQty <= 0) {
      handleQuickRemovePart(index);
      return;
    }
    const target = quickOrderForm.selectedParts[index];
    if (target?.productId) {
      const prod = products.find((p) => p.id === target.productId);
      if (prod && productTracksInventory(prod) && newQty > prod.stock) {
        setQuickOrderError(`Stock máximo disponible para "${prod.name}": ${prod.stock} unidades.`);
        return;
      }
    }
    setQuickOrderError(null);
    setQuickOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      const item = nextParts[index];
      nextParts[index] = {
        ...item,
        quantity: newQty,
        total: item.unitPrice * newQty,
      };
      return { ...prev, selectedParts: nextParts };
    });
  };

  const handleQuickUpdatePartPrice = (index: number, newPrice: number) => {
    setQuickOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      const item = nextParts[index];
      nextParts[index] = {
        ...item,
        unitPrice: newPrice,
        total: newPrice * item.quantity,
      };
      return { ...prev, selectedParts: nextParts };
    });
  };

  const handleQuickRemovePart = (index: number) => {
    setQuickOrderForm((prev) => ({
      ...prev,
      selectedParts: prev.selectedParts.filter((_, i) => i !== index),
    }));
  };

  const handleSubmitQuickOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const workDesc = quickOrderForm.workDescription.trim();
    if (!workDesc) {
      setQuickOrderError('Escribe o selecciona el trabajo rápido realizado.');
      return;
    }

    const laborUSD = Math.max(0, Math.round((parseFloat(quickOrderForm.laborCost) || 0) * 100) / 100);
    const partsUSD =
      Math.round(quickOrderForm.selectedParts.reduce((sum, p) => sum + p.total, 0) * 100) / 100;
    const totalCostUSD = Math.round((laborUSD + partsUSD) * 100) / 100;

    if (totalCostUSD <= 0) {
      setQuickOrderError('Ingresa un monto de mano de obra o agrega al menos un repuesto.');
      return;
    }

    setQuickOrderError(null);

    const assignedTechRecord = resolveTechnicianForOrder({
      assignedTechnicianId: quickOrderForm.assignedTechnicianId,
      assignedTechnician: quickOrderForm.assignedTechnician,
      assignedTechnicianPhone: quickOrderForm.assignedTechnicianPhone,
    });
    const resolvedTechName = assignedTechRecord?.name || quickOrderForm.assignedTechnician.trim() || '';
    const resolvedTechId = assignedTechRecord?.id || quickOrderForm.assignedTechnicianId || undefined;
    const resolvedTechPhone =
      assignedTechRecord?.phone || quickOrderForm.assignedTechnicianPhone || undefined;

    const cleanPlate = quickOrderForm.plate.trim().toUpperCase();
    const cleanMotoRef = quickOrderForm.motoRef.trim();

    const motorcycle: Motorcycle = {
      plate: cleanPlate || 'RÁPIDA',
      brand: '',
      model: cleanMotoRef || 'Atención Rápida',
      year: 0,
      color: '',
      mileage: 0,
    };

    const quickServicesList: ServiceItem[] | undefined =
      laborUSD > 0
        ? [
            {
              id: `q-srv-${Date.now()}`,
              name: workDesc,
              cost: laborUSD,
              technician: resolvedTechName || undefined,
              technicianId: resolvedTechId,
            },
          ]
        : undefined;

    const initialPaymentPayload =
      quickOrderForm.paymentMode === 'PAGADO'
        ? {
            mode: 'PAGADO' as ServiceOrderPaymentStatus,
            amountUSD: totalCostUSD,
            amountBs: Math.round(totalCostUSD * rate * 100) / 100,
            currencyMode: (isBsPaymentMethod(quickOrderForm.paymentMethod)
              ? 'BS'
              : 'USD') as PaymentCurrencyMode,
            paymentMethod: quickOrderForm.paymentMethod,
            pagoMovilAccount:
              quickOrderForm.paymentMethod === 'Pago Móvil'
                ? quickOrderForm.pagoMovilAccount
                : undefined,
            reference: quickOrderForm.paymentReference.trim() || undefined,
            notes: 'Cobro inmediato · Orden rápida fuera del taller',
            syncToTreasury: quickOrderForm.syncToTreasury,
          }
        : undefined;

    const createdOrder = createServiceOrder({
      entryType: 'MOTOCICLETA',
      isQuickOrder: true,
      customerId: quickOrderForm.customerId || '',
      customerName: quickOrderForm.customerName.trim() || 'Cliente Rápido',
      customerPhone: quickOrderForm.customerPhone.trim() || 'N/A',
      customerDocument: quickOrderForm.customerDocument.trim() || undefined,
      customerCity: quickOrderForm.customerCity.trim() || undefined,
      customerAddress: quickOrderForm.customerAddress.trim() || undefined,
      motorcycle,
      serviceType: quickOrderForm.serviceType,
      fuelLevel: '1/2',
      reportedIssue: workDesc,
      diagnosis: 'Atención rápida fuera del taller (sin ficha de ingreso formal)',
      partsUsed: quickOrderForm.selectedParts,
      servicesList: quickServicesList,
      laborCost: laborUSD,
      totalCost: totalCostUSD,
      status: quickOrderForm.status,
      assignedTechnician: resolvedTechName || undefined,
      assignedTechnicianId: resolvedTechId,
      assignedTechnicianPhone: resolvedTechPhone,
      estimatedDelivery: 'Atención inmediata',
      notes: quickOrderForm.notes.trim() || undefined,
      ...(initialPaymentPayload ? { initialPayment: initialPaymentPayload } : {}),
    });

    setIsQuickOrderModalOpen(false);
    setQuickOrderForm(initialQuickOrderForm);
    setShowQuickPartsPicker(false);
    setEditSuccessMessage(
      `¡Orden Rápida #${createdOrder.orderNumber} registrada (${formatUSD(totalCostUSD)})!`
    );
    setTimeout(() => setEditSuccessMessage(null), 5000);
  };

  const handleSwitchNewOrderEntryType = (nextType: ServiceOrderEntryType) => {
    setNewOrderError(null);
    setOrderForm((prev) => ({
      ...prev,
      entryType: nextType,
      serviceType: nextType === 'ASIENTO' ? 'Tapicería y Asientos' : prev.serviceType === 'Tapicería y Asientos' ? 'Mecánica General' : prev.serviceType,
      laborCostUSD: nextType === 'ASIENTO' && prev.laborCostUSD === 15 ? 0 : nextType === 'MOTOCICLETA' && prev.laborCostUSD === 0 ? 15 : prev.laborCostUSD,
    }));
  };

  const handleAddInventoryPartToNewOrder = (prod: Product, qty: number) => {
    setNewOrderError(null);
    setOrderForm((prev) => {
      const existingIdx = prev.selectedParts.findIndex((p) => p.productId === prod.id);
      if (existingIdx >= 0) {
        const nextParts = [...prev.selectedParts];
        const nextQty = nextParts[existingIdx].quantity + qty;
        nextParts[existingIdx] = {
          ...nextParts[existingIdx],
          quantity: nextQty,
          total: nextParts[existingIdx].unitPrice * nextQty,
        };
        return { ...prev, selectedParts: nextParts };
      }
      const item: SaleItem = {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        category: prod.category,
        imageUrl: getBestRealProductImage(prod) || undefined,
        quantity: qty,
        unitPrice: prod.salePrice,
        total: prod.salePrice * qty,
      };
      return { ...prev, selectedParts: [...prev.selectedParts, item] };
    });
  };

  const handleAddCustomPartToNewOrder = (
    name: string,
    unitPriceUSD: number,
    qty: number,
    options?: { saveToInventory?: boolean; initialStock?: number; imageUrl?: string }
  ) => {
    setNewOrderError(null);
    const defaultCategory = orderForm.entryType === 'ASIENTO' ? 'Tapicería' : 'Accesorios';
    const cleanPhoto = options?.imageUrl ? normalizeImageUrl(options.imageUrl) : '';
    let item: SaleItem;

    if (options?.saveToInventory) {
      const created = addProduct({
        sku: `REP-${Date.now().toString().slice(-6)}`,
        name,
        category: defaultCategory,
        description:
          orderForm.entryType === 'ASIENTO'
            ? 'Material / repuesto de asiento creado desde Órdenes de Taller'
            : 'Repuesto creado desde Órdenes de Taller',
        costPrice: 0,
        salePrice: unitPriceUSD,
        stock: Math.max(qty, options.initialStock || qty),
        minStock: 1,
        brand: 'Genérico',
        compatibility: orderForm.model.trim() || 'Universal',
        imageUrl: cleanPhoto,
        ...(cleanPhoto ? { imageUrls: [cleanPhoto] } : {}),
      });
      item = {
        productId: created.id,
        sku: created.sku,
        name: created.name,
        category: created.category,
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    } else {
      item = {
        sku: `REP-EXT-${Date.now().toString().slice(-4)}`,
        name,
        category: defaultCategory,
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    }

    setOrderForm((prev) => ({
      ...prev,
      selectedParts: [...prev.selectedParts, item],
    }));
  };

  const handleUpdatePartPhotoInNewOrder = (index: number, imageUrl: string) => {
    const cleanUrl = normalizeImageUrl(imageUrl);
    if (!cleanUrl) return;
    const target = orderForm.selectedParts[index];
    setOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      if (!nextParts[index]) return prev;
      nextParts[index] = { ...nextParts[index], imageUrl: cleanUrl };
      return { ...prev, selectedParts: nextParts };
    });
    if (target?.productId) {
      const prod = products.find((p) => p.id === target.productId);
      const existing = prod
        ? getProductImages(prod, false).filter((u) => !isPresetFallbackImageUrl(u) && !isStaleViteAssetUrl(u) && u !== cleanUrl)
        : [];
      updateProduct(target.productId, { imageUrl: cleanUrl, imageUrls: [cleanUrl, ...existing].slice(0, 6) });
    }
  };

  const handleUpdatePartQtyInNewOrder = (index: number, newQty: number) => {
    if (newQty <= 0) {
      handleRemovePartFromOrder(index);
      return;
    }
    const target = orderForm.selectedParts[index];
    if (target?.productId) {
      const prod = products.find((p) => p.id === target.productId);
      if (prod && productTracksInventory(prod) && newQty > prod.stock) {
        setNewOrderError(`Stock máximo disponible para "${prod.name}": ${prod.stock} unidades.`);
        return;
      }
    }
    setNewOrderError(null);
    setOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      const item = nextParts[index];
      nextParts[index] = {
        ...item,
        quantity: newQty,
        total: item.unitPrice * newQty,
      };
      return { ...prev, selectedParts: nextParts };
    });
  };

  const handleUpdatePartPriceInNewOrder = (index: number, newPrice: number) => {
    setOrderForm((prev) => {
      const nextParts = [...prev.selectedParts];
      const item = nextParts[index];
      nextParts[index] = {
        ...item,
        unitPrice: newPrice,
        total: newPrice * item.quantity,
      };
      return { ...prev, selectedParts: nextParts };
    });
  };

  const handleRemovePartFromOrder = (index: number) => {
    setOrderForm((prev) => ({
      ...prev,
      selectedParts: prev.selectedParts.filter((_, i) => i !== index),
    }));
  };

  const handleAddServiceToNewOrder = (name?: string, cost?: number, forceSavePreset?: boolean) => {
    setNewOrderError(null);
    const isManualEntry = name === undefined;
    const sName = (name || newServiceName).trim();
    const sCost = cost !== undefined ? cost : parseFloat(String(newServiceCost)) || 0;

    if (!sName) {
      setNewOrderError('Ingresa el nombre del servicio o reparación.');
      return;
    }
    if (sCost <= 0) {
      setNewOrderError('Ingresa el costo del servicio en USD.');
      return;
    }

    if (forceSavePreset || (isManualEntry && newServiceSavePreset)) {
      handleSaveWorkshopServicePreset(
        sName,
        sCost,
        orderForm.entryType === 'ASIENTO' ? 'ASIENTO' : 'GENERAL'
      );
    }

    const isExternalEntry = isManualEntry && newServiceIsExternal;
    const pickedTech = isExternalEntry
      ? newServiceTechId || newServiceTech
        ? resolveTechnicianForOrder({
            assignedTechnicianId: newServiceTechId,
            assignedTechnician: newServiceTech,
          })
        : null
      : resolveTechnicianForOrder({
          assignedTechnicianId: newServiceTechId || orderForm.assignedTechnicianId,
          assignedTechnician: newServiceTech || orderForm.assignedTechnician,
        });

    const cleanExternalProvider = newServiceExternalProvider.trim();
    const cleanReceiverName = newServicePaymentReceiverName.trim();
    const resolvedReceiverName =
      cleanReceiverName ||
      (newServicePaymentReceiverType === 'PROVEEDOR_EXTERNO' ? cleanExternalProvider : '') ||
      (newServicePaymentReceiverType === 'TECNICO' ? pickedTech?.name || newServiceTech.trim() : '');

    const newService: ServiceItem = {
      id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: sName,
      cost: sCost,
      technician: isExternalEntry
        ? pickedTech?.name || newServiceTech.trim() || undefined
        : pickedTech?.name || newServiceTech.trim() || orderForm.assignedTechnician || undefined,
      technicianId: isExternalEntry
        ? pickedTech?.id || newServiceTechId || undefined
        : pickedTech?.id || newServiceTechId || orderForm.assignedTechnicianId || undefined,
      ...(isExternalEntry
        ? {
            isExternal: true,
            externalProvider: cleanExternalProvider || undefined,
            externalPaymentReceiverType: newServicePaymentReceiverType,
            externalPaymentReceiverName: resolvedReceiverName || undefined,
          }
        : {}),
    };

    setOrderForm((prev) => {
      const nextServices = [...prev.servicesList, newService];
      const totalLabor = nextServices.reduce((sum, s) => sum + s.cost, 0);
      return {
        ...prev,
        servicesList: nextServices,
        laborCostUSD: totalLabor,
      };
    });

    if (isManualEntry) {
      setNewServiceName('');
      setNewServiceCost('');
      setNewServiceSavePreset(false);
      setNewServiceIsExternal(false);
      setNewServiceExternalProvider('');
      setNewServicePaymentReceiverType('PROVEEDOR_EXTERNO');
      setNewServicePaymentReceiverName('');
      if (isExternalEntry) {
        setNewServiceTech('');
        setNewServiceTechId('');
      }
    }
  };

  const handleRemoveServiceFromNewOrder = (index: number) => {
    setOrderForm((prev) => {
      const nextServices = prev.servicesList.filter((_, i) => i !== index);
      const totalLabor =
        nextServices.length > 0 ? nextServices.reduce((sum, s) => sum + s.cost, 0) : 0;
      return {
        ...prev,
        servicesList: nextServices,
        laborCostUSD: totalLabor,
      };
    });
  };

  const handleUpdateServiceCostInNewOrder = (index: number, newCost: number) => {
    setOrderForm((prev) => {
      const nextServices = [...prev.servicesList];
      nextServices[index] = { ...nextServices[index], cost: newCost };
      const totalLabor = nextServices.reduce((sum, s) => sum + s.cost, 0);
      return {
        ...prev,
        servicesList: nextServices,
        laborCostUSD: totalLabor,
      };
    });
  };

  const handleUpdateServiceTechnicianInNewOrder = (
    index: number,
    tech: { id: string; name: string; phone: string } | null
  ) => {
    setOrderForm((prev) => {
      const nextServices = [...prev.servicesList];
      nextServices[index] = {
        ...nextServices[index],
        technician: tech ? tech.name : undefined,
        technicianId: tech ? tech.id : undefined,
      };
      return {
        ...prev,
        servicesList: nextServices,
      };
    });
  };

  const handleUpdateServiceExternalInNewOrder = (
    index: number,
    updates: Partial<
      Pick<
        ServiceItem,
        | 'isExternal'
        | 'externalProvider'
        | 'externalPaymentReceiverType'
        | 'externalPaymentReceiverName'
      >
    >
  ) => {
    setOrderForm((prev) => {
      const nextServices = [...prev.servicesList];
      const current = nextServices[index];
      if (!current) return prev;
      const merged: ServiceItem = {
        ...current,
        ...updates,
      };
      if (!merged.isExternal) {
        delete merged.externalProvider;
        delete merged.externalPaymentReceiverType;
        delete merged.externalPaymentReceiverName;
      } else if (!merged.externalPaymentReceiverType) {
        merged.externalPaymentReceiverType = 'PROVEEDOR_EXTERNO';
      }
      nextServices[index] = merged;
      return {
        ...prev,
        servicesList: nextServices,
      };
    });
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const isSeat = orderForm.entryType === 'ASIENTO';

    if (isSeat) {
      if (!orderForm.customerName.trim()) {
        setNewOrderError('Por favor selecciona o ingresa el nombre del cliente.');
        return;
      }
      if (!orderForm.model.trim()) {
        setNewOrderError('Por favor ingresa el modelo de la moto del asiento.');
        return;
      }
      if (!orderForm.seatIntakePhoto) {
        setNewOrderError(
          'La foto de cómo se recibió el asiento es obligatoria para crear la orden.'
        );
        return;
      }
      if (!orderForm.reportedIssue.trim()) {
        setNewOrderError('Por favor ingresa la descripción del trabajo por hacerle al asiento.');
        return;
      }
    } else if (!orderForm.customerName.trim() || !orderForm.customerPhone.trim() || !orderForm.plate.trim()) {
      setNewOrderError('Por favor completa nombre del cliente, teléfono de WhatsApp y placa de la moto.');
      return;
    }
    setNewOrderError(null);

    const normDoc = normalizeDoc(orderForm.customerDocument);
    const normPhone = normalizePhoneDigits(orderForm.customerPhone);
    const normName = normalizeText(orderForm.customerName);
    const existedBefore =
      Boolean(orderForm.customerId && customers.some((c) => c.id === orderForm.customerId)) ||
      customers.some(
        (c) =>
          (normDoc && normalizeDoc(c.documentId) === normDoc) ||
          (normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone) ||
          normalizeText(c.name) === normName
      );

    const partsTotalUSD = orderForm.selectedParts.reduce((sum, p) => sum + p.total, 0);
    const laborTotalUSD =
      orderForm.servicesList.length > 0
        ? orderForm.servicesList.reduce((sum, s) => sum + s.cost, 0)
        : Number(orderForm.laborCostUSD) || 0;
    const totalCostUSD = partsTotalUSD + laborTotalUSD;

    const motorcycle: Motorcycle = isSeat
      ? {
          plate: 'ASIENTO',
          brand: '',
          model: orderForm.model.trim(),
          year: 0,
          color: '',
          mileage: 0,
        }
      : {
          plate: orderForm.plate.toUpperCase().trim(),
          brand: orderForm.brand.trim() || 'Bera',
          model: orderForm.model.trim() || 'SBR 150',
          year: Number(orderForm.year),
          color: orderForm.color.trim() || 'Negro',
          mileage: Number(orderForm.mileage),
          ...(orderForm.serialChassis.trim()
            ? { serialChassis: orderForm.serialChassis.trim().toUpperCase() }
            : {}),
          ...(orderForm.serialEngine.trim()
            ? { serialEngine: orderForm.serialEngine.trim().toUpperCase() }
            : {}),
        };

    const firstServiceWithTech = orderForm.servicesList.find(
      (s) => Boolean(s.technicianId) || Boolean((s.technician || '').trim())
    );
    const assignedTechRecord = resolveTechnicianForOrder({
      assignedTechnicianId: orderForm.assignedTechnicianId || firstServiceWithTech?.technicianId,
      assignedTechnician: orderForm.assignedTechnician || firstServiceWithTech?.technician,
      assignedTechnicianPhone: orderForm.assignedTechnicianPhone,
    });

    const resolvedTechName =
      assignedTechRecord?.name ||
      orderForm.assignedTechnician.trim() ||
      firstServiceWithTech?.technician ||
      '';
    const resolvedTechId =
      assignedTechRecord?.id ||
      orderForm.assignedTechnicianId ||
      firstServiceWithTech?.technicianId ||
      undefined;
    const resolvedTechPhone = assignedTechRecord?.phone || orderForm.assignedTechnicianPhone || undefined;

    let initialPaymentPayload:
      | {
          mode: ServiceOrderPaymentStatus;
          amountUSD?: number;
          amountBs?: number;
          currencyMode?: PaymentCurrencyMode;
          paymentMethod: PaymentMethod;
          pagoMovilAccount?: PagoMovilAccountOption;
          reference?: string;
          notes?: string;
          syncToTreasury?: boolean;
        }
      | undefined;

    if (orderForm.initialPaymentMode === 'ABONO') {
      const rawAbono = parseFloat(orderForm.initialPaymentAmount) || 0;
      if (rawAbono <= 0) {
        setNewOrderError(
          orderForm.initialPaymentCurrency === 'BS'
            ? 'Ingresa el monto del abono inicial en Bolívares mayor a 0.'
            : 'Ingresa el monto del abono inicial en USD mayor a 0.'
        );
        return;
      }
      const abonoBs =
        orderForm.initialPaymentCurrency === 'BS'
          ? Math.round(rawAbono * 100) / 100
          : Math.round(rawAbono * rate * 100) / 100;
      const abonoUSD =
        orderForm.initialPaymentCurrency === 'BS'
          ? Math.round((abonoBs / (rate || 1)) * 100) / 100
          : Math.round(rawAbono * 100) / 100;

      initialPaymentPayload = {
        mode: 'ABONO',
        amountUSD: abonoUSD,
        amountBs: abonoBs,
        currencyMode: orderForm.initialPaymentCurrency,
        paymentMethod: orderForm.initialPaymentMethod,
        pagoMovilAccount:
          orderForm.initialPaymentMethod === 'Pago Móvil'
            ? orderForm.initialPaymentPagoMovilAccount
            : undefined,
        reference: orderForm.initialPaymentReference.trim() || undefined,
        notes: orderForm.initialPaymentNotes.trim() || undefined,
        syncToTreasury: orderForm.initialPaymentSyncTreasury,
      };
    } else if (orderForm.initialPaymentMode === 'PAGADO') {
      initialPaymentPayload = {
        mode: 'PAGADO',
        amountUSD: totalCostUSD,
        amountBs: Math.round(totalCostUSD * rate * 100) / 100,
        currencyMode: isBsPaymentMethod(orderForm.initialPaymentMethod) ? 'BS' : 'USD',
        paymentMethod: orderForm.initialPaymentMethod,
        pagoMovilAccount:
          orderForm.initialPaymentMethod === 'Pago Móvil'
            ? orderForm.initialPaymentPagoMovilAccount
            : undefined,
        reference: orderForm.initialPaymentReference.trim() || undefined,
        notes: orderForm.initialPaymentNotes.trim() || undefined,
        syncToTreasury: orderForm.initialPaymentSyncTreasury,
      };
    }

    const coverPartsInNew = orderForm.selectedParts.filter((p) => isSeatCoverSaleItem(p));
    const coverRefPriceNew =
      coverPartsInNew.length > 0
        ? coverPartsInNew.reduce((s, p) => s + p.total, 0)
        : isSeat
          ? totalCostUSD
          : 0;
    const builtCoverLaborNew =
      isSeat || coverPartsInNew.length > 0
        ? buildSeatCoverFabricationLabor({
            ...orderForm.coverLabor,
            coverSalePriceUSD: coverRefPriceNew,
          })
        : undefined;

    const newOrder = createServiceOrder({
      entryType: orderForm.entryType,
      customerId: orderForm.customerId || '',
      customerName: orderForm.customerName.trim(),
      customerPhone: orderForm.customerPhone.trim() || 'N/A',
      customerDocument: orderForm.customerDocument.trim() || undefined,
      customerCity: orderForm.customerCity.trim() || undefined,
      customerAddress: orderForm.customerAddress.trim() || undefined,
      motorcycleId: !isSeat ? orderForm.motorcycleId || undefined : undefined,
      motorcycle,
      serviceType: isSeat ? 'Tapicería y Asientos' : orderForm.serviceType,
      fuelLevel: orderForm.fuelLevel,
      isWarranty: orderForm.isWarranty || undefined,
      warrantyOriginalOrderNumber:
        orderForm.isWarranty && orderForm.warrantyOriginalOrderNumber.trim()
          ? orderForm.warrantyOriginalOrderNumber.trim()
          : undefined,
      warrantyNotes:
        orderForm.isWarranty && orderForm.warrantyNotes.trim()
          ? orderForm.warrantyNotes.trim()
          : undefined,
      reportedIssue: orderForm.reportedIssue.trim(),
      diagnosis: orderForm.diagnosis.trim() || undefined,
      seatIntakePhoto: orderForm.seatIntakePhoto
        ? normalizeImageUrl(orderForm.seatIntakePhoto)
        : undefined,
      seatDeliveryPhoto: orderForm.seatDeliveryPhoto
        ? normalizeImageUrl(orderForm.seatDeliveryPhoto)
        : undefined,
      coverFabricationLabor: builtCoverLaborNew,
      partsUsed: orderForm.selectedParts,
      servicesList: orderForm.servicesList.length > 0 ? orderForm.servicesList : undefined,
      laborCost: laborTotalUSD,
      totalCost: totalCostUSD,
      status: 'CREADA',
      assignedTechnician: resolvedTechName || undefined,
      assignedTechnicianId: resolvedTechId,
      assignedTechnicianPhone: resolvedTechPhone,
      estimatedDelivery: orderForm.estimatedDelivery.trim() || undefined,
      ...(initialPaymentPayload ? { initialPayment: initialPaymentPayload } : {}),
    });

    const shouldNotifyTech = Boolean(orderForm.notifyTechnicianOnCreate && resolvedTechName);

    setIsNewOrderModalOpen(false);
    setOrderForm(initialOrderForm);

    if (!existedBefore) {
      setEditSuccessMessage(
        isSeat
          ? `¡Orden de Asiento #${newOrder.orderNumber} creada! Cliente "${newOrder.customerName}" guardado en la base de datos.`
          : `¡Orden #${newOrder.orderNumber} creada! Cliente "${newOrder.customerName}" guardado en la base de datos de clientes.`
      );
      setTimeout(() => setEditSuccessMessage(null), 5000);
    } else if (isSeat) {
      setEditSuccessMessage(`¡Orden de Asiento #${newOrder.orderNumber} creada con éxito!`);
      setTimeout(() => setEditSuccessMessage(null), 4500);
    }

    // Build notifications for Client AND Assigned Technician
    const canNotifyClient = hasValidWhatsAppPhone(newOrder.customerPhone);
    const customerNotif = buildServiceStatusWhatsAppMessage(newOrder, settings);
    const techPayload = shouldNotifyTech
      ? buildTechnicianAssignedOrderWhatsAppMessage(
          newOrder,
          assignedTechRecord || {
            name: resolvedTechName,
            phone: resolvedTechPhone || '',
            commissionRate: 0,
            specialty: newOrder.serviceType,
          },
          settings
        )
      : null;

    if (canNotifyClient || !isSeat) {
      setWhatsappModalData({
        title: `Orden ${newOrder.orderNumber} Creada · Notificar a Cliente`,
        message: customerNotif.message,
        url: customerNotif.url,
        phone: newOrder.customerPhone,
        recipientName: newOrder.customerName,
        primaryLabel: '1. Cliente',
        ...(techPayload
          ? {
              secondaryNotification: {
                label: '2. Técnico Asignado',
                title: `Orden ${newOrder.orderNumber} · Notificar al Técnico`,
                message: techPayload.message,
                url: techPayload.url,
                phone: resolvedTechPhone || '',
                recipientName: resolvedTechName,
                isTechnician: true,
              },
            }
          : {}),
      });
    } else if (techPayload) {
      setWhatsappModalData({
        title: `Orden ${newOrder.orderNumber} · Notificar al Técnico`,
        message: techPayload.message,
        url: techPayload.url,
        phone: resolvedTechPhone || '',
        recipientName: resolvedTechName,
        isTechnician: true,
      });
    }
  };

  const handleOpenEditModal = (order: ServiceOrder) => {
    setEditingOrder(order);
    setEditOrderError(null);

    const matchedTech = resolveTechnicianForOrder(order);

    let initialServices: ServiceItem[] = [];
    if (order.servicesList && order.servicesList.length > 0) {
      initialServices = order.servicesList.map((s) => {
        const srvTech = resolveTechnicianForOrder({
          assignedTechnicianId: s.technicianId,
          assignedTechnician: s.technician,
        });
        return {
          ...s,
          technician: srvTech?.name || s.technician,
          technicianId: srvTech?.id || s.technicianId,
        };
      });
    } else if (order.laborCost > 0) {
      initialServices = [
        {
          id: `srv-${Date.now()}-1`,
          name: `Mano de Obra (${order.serviceType})`,
          cost: order.laborCost,
          technician: matchedTech?.name || order.assignedTechnician,
          technicianId: matchedTech?.id || order.assignedTechnicianId,
        },
      ];
    }

    // Match linked registered customer by id, documentId, phone, or name
    const matchedCustomer =
      (order.customerId && customers.find((c) => c.id === order.customerId)) ||
      customers.find(
        (c) =>
          (order.customerDocument &&
            normalizeDoc(c.documentId) === normalizeDoc(order.customerDocument)) ||
          (order.customerPhone &&
            normalizePhoneDigits(c.phone) === normalizePhoneDigits(order.customerPhone)) ||
          normalizeText(c.name) === normalizeText(order.customerName)
      );

    setEditCustomerMode(matchedCustomer || customers.length > 0 ? 'existing' : 'new');

    setEditForm({
      id: order.id,
      orderNumber: order.orderNumber,
      entryType: order.entryType || 'MOTOCICLETA',
      customerId: matchedCustomer?.id || order.customerId || '',
      customerName: order.customerName,
      customerPhone:
        order.customerPhone && order.customerPhone !== 'N/A'
          ? order.customerPhone
          : matchedCustomer?.phone && matchedCustomer.phone !== 'N/A'
            ? matchedCustomer.phone
            : '',
      customerDocument: order.customerDocument || matchedCustomer?.documentId || '',
      customerCity: matchedCustomer?.city || '',
      customerAddress: matchedCustomer?.address || '',
      plate: order.motorcycle.plate,
      brand: order.motorcycle.brand,
      model: order.motorcycle.model,
      year: order.motorcycle.year || new Date().getFullYear(),
      color: order.motorcycle.color,
      mileage: order.motorcycle.mileage || 0,
      fuelLevel: order.fuelLevel,
      isWarranty: Boolean(order.isWarranty),
      warrantyOriginalOrderNumber: order.warrantyOriginalOrderNumber || '',
      warrantyNotes: order.warrantyNotes || '',
      serviceType: order.serviceType,
      reportedIssue: order.reportedIssue,
      diagnosis: order.diagnosis || '',
      seatIntakePhoto: order.seatIntakePhoto || '',
      seatDeliveryPhoto: order.seatDeliveryPhoto || '',
      assignedTechnician: matchedTech?.name || order.assignedTechnician || '',
      assignedTechnicianId: matchedTech?.id || order.assignedTechnicianId || '',
      assignedTechnicianPhone: matchedTech?.phone || order.assignedTechnicianPhone || '',
      estimatedDelivery: order.estimatedDelivery || '',
      status: order.status,
      notes: order.notes || '',
      selectedParts: (order.partsUsed || []).map((p) => ({ ...p })),
      servicesList: initialServices,
      laborCost: order.laborCost,
      coverLabor: createSeatCoverLaborDraft(order.coverFabricationLabor),
    });

    setEditServiceName('');
    setEditServiceCost('');
    setEditServiceTech(matchedTech?.name || order.assignedTechnician || '');
    setEditServiceTechId(matchedTech?.id || order.assignedTechnicianId || '');

    setIsEditModalOpen(true);
  };

  const handleAddInventoryPartToEditOrder = (prod: Product, qty: number) => {
    setEditOrderError(null);
    setEditForm((prev) => {
      const existingIdx = prev.selectedParts.findIndex((p) => p.productId === prod.id);
      if (existingIdx >= 0) {
        const nextParts = [...prev.selectedParts];
        const nextQty = nextParts[existingIdx].quantity + qty;
        nextParts[existingIdx] = {
          ...nextParts[existingIdx],
          quantity: nextQty,
          total: nextParts[existingIdx].unitPrice * nextQty,
        };
        return { ...prev, selectedParts: nextParts };
      }
      const item: SaleItem = {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        category: prod.category,
        imageUrl: getBestRealProductImage(prod) || undefined,
        quantity: qty,
        unitPrice: prod.salePrice,
        total: prod.salePrice * qty,
      };
      return { ...prev, selectedParts: [...prev.selectedParts, item] };
    });
  };

  const handleAddCustomPartToEditOrder = (
    name: string,
    unitPriceUSD: number,
    qty: number,
    options?: { saveToInventory?: boolean; initialStock?: number; imageUrl?: string }
  ) => {
    setEditOrderError(null);
    const defaultCategory = editForm.entryType === 'ASIENTO' ? 'Tapicería' : 'Accesorios';
    const cleanPhoto = options?.imageUrl ? normalizeImageUrl(options.imageUrl) : '';
    let item: SaleItem;

    if (options?.saveToInventory) {
      const created = addProduct({
        sku: `REP-${Date.now().toString().slice(-6)}`,
        name,
        category: defaultCategory,
        description:
          editForm.entryType === 'ASIENTO'
            ? 'Material / repuesto de asiento creado desde Órdenes de Taller'
            : 'Repuesto creado desde Órdenes de Taller',
        costPrice: 0,
        salePrice: unitPriceUSD,
        stock: Math.max(qty, options.initialStock || qty),
        minStock: 1,
        brand: 'Genérico',
        compatibility: editForm.model.trim() || 'Universal',
        imageUrl: cleanPhoto,
        ...(cleanPhoto ? { imageUrls: [cleanPhoto] } : {}),
      });
      item = {
        productId: created.id,
        sku: created.sku,
        name: created.name,
        category: created.category,
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    } else {
      item = {
        sku: `REP-EXT-${Date.now().toString().slice(-4)}`,
        name,
        category: defaultCategory,
        imageUrl: cleanPhoto || undefined,
        quantity: qty,
        unitPrice: unitPriceUSD,
        total: unitPriceUSD * qty,
      };
    }

    setEditForm((prev) => ({
      ...prev,
      selectedParts: [...prev.selectedParts, item],
    }));
  };

  const handleUpdatePartPhotoInEdit = (index: number, imageUrl: string) => {
    const cleanUrl = normalizeImageUrl(imageUrl);
    if (!cleanUrl) return;
    const target = editForm.selectedParts[index];
    setEditForm((prev) => {
      const parts = [...prev.selectedParts];
      if (!parts[index]) return prev;
      parts[index] = { ...parts[index], imageUrl: cleanUrl };
      return { ...prev, selectedParts: parts };
    });
    if (target?.productId) {
      const prod = products.find((p) => p.id === target.productId);
      const existing = prod
        ? getProductImages(prod, false).filter((u) => !isPresetFallbackImageUrl(u) && !isStaleViteAssetUrl(u) && u !== cleanUrl)
        : [];
      updateProduct(target.productId, { imageUrl: cleanUrl, imageUrls: [cleanUrl, ...existing].slice(0, 6) });
    }
  };

  const handleUpdatePartQtyInEdit = (index: number, newQty: number) => {
    if (newQty <= 0) {
      handleRemovePartFromEdit(index);
      return;
    }
    setEditForm((prev) => {
      const parts = [...prev.selectedParts];
      const p = parts[index];
      parts[index] = {
        ...p,
        quantity: newQty,
        total: p.unitPrice * newQty,
      };
      return { ...prev, selectedParts: parts };
    });
  };

  const handleUpdatePartPriceInEdit = (index: number, newPrice: number) => {
    setEditForm((prev) => {
      const parts = [...prev.selectedParts];
      const p = parts[index];
      parts[index] = {
        ...p,
        unitPrice: newPrice,
        total: newPrice * p.quantity,
      };
      return { ...prev, selectedParts: parts };
    });
  };

  const handleRemovePartFromEdit = (index: number) => {
    setEditForm((prev) => ({
      ...prev,
      selectedParts: prev.selectedParts.filter((_, i) => i !== index),
    }));
  };

  const handleAddServiceToEdit = (name?: string, cost?: number, forceSavePreset?: boolean) => {
    setEditOrderError(null);
    const isManualEntry = name === undefined;
    const sName = (name || editServiceName).trim();
    const sCost = cost !== undefined ? cost : parseFloat(String(editServiceCost)) || 0;

    if (!sName) {
      setEditOrderError('Ingresa el nombre del servicio o reparación.');
      return;
    }
    if (sCost <= 0) {
      setEditOrderError('Ingresa el costo del servicio en USD.');
      return;
    }

    if (forceSavePreset || (isManualEntry && editServiceSavePreset)) {
      handleSaveWorkshopServicePreset(
        sName,
        sCost,
        editForm.entryType === 'ASIENTO' ? 'ASIENTO' : 'GENERAL'
      );
    }

    const isExternalEntry = isManualEntry && editServiceIsExternal;
    const pickedTech = isExternalEntry
      ? editServiceTechId || editServiceTech
        ? resolveTechnicianForOrder({
            assignedTechnicianId: editServiceTechId,
            assignedTechnician: editServiceTech,
          })
        : null
      : resolveTechnicianForOrder({
          assignedTechnicianId: editServiceTechId || editForm.assignedTechnicianId,
          assignedTechnician: editServiceTech || editForm.assignedTechnician,
        });

    const cleanExternalProvider = editServiceExternalProvider.trim();
    const cleanReceiverName = editServicePaymentReceiverName.trim();
    const resolvedReceiverName =
      cleanReceiverName ||
      (editServicePaymentReceiverType === 'PROVEEDOR_EXTERNO' ? cleanExternalProvider : '') ||
      (editServicePaymentReceiverType === 'TECNICO' ? pickedTech?.name || editServiceTech.trim() : '');

    const newService: ServiceItem = {
      id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: sName,
      cost: sCost,
      technician: isExternalEntry
        ? pickedTech?.name || editServiceTech.trim() || undefined
        : pickedTech?.name || editServiceTech.trim() || editForm.assignedTechnician || undefined,
      technicianId: isExternalEntry
        ? pickedTech?.id || editServiceTechId || undefined
        : pickedTech?.id || editServiceTechId || editForm.assignedTechnicianId || undefined,
      ...(isExternalEntry
        ? {
            isExternal: true,
            externalProvider: cleanExternalProvider || undefined,
            externalPaymentReceiverType: editServicePaymentReceiverType,
            externalPaymentReceiverName: resolvedReceiverName || undefined,
          }
        : {}),
    };

    setEditForm((prev) => {
      const nextServices = [...prev.servicesList, newService];
      const totalLabor = nextServices.reduce((sum, s) => sum + s.cost, 0);
      return {
        ...prev,
        servicesList: nextServices,
        laborCost: totalLabor,
      };
    });

    if (isManualEntry) {
      setEditServiceName('');
      setEditServiceCost('');
      setEditServiceSavePreset(false);
      setEditServiceIsExternal(false);
      setEditServiceExternalProvider('');
      setEditServicePaymentReceiverType('PROVEEDOR_EXTERNO');
      setEditServicePaymentReceiverName('');
      if (isExternalEntry) {
        setEditServiceTech('');
        setEditServiceTechId('');
      }
    }
  };

  const handleRemoveServiceFromEdit = (index: number) => {
    setEditForm((prev) => {
      const nextServices = prev.servicesList.filter((_, i) => i !== index);
      const totalLabor = nextServices.reduce((sum, s) => sum + s.cost, 0);
      return {
        ...prev,
        servicesList: nextServices,
        laborCost: totalLabor,
      };
    });
  };

  const handleUpdateServiceCostInEdit = (index: number, newCost: number) => {
    setEditForm((prev) => {
      const nextServices = [...prev.servicesList];
      nextServices[index] = { ...nextServices[index], cost: newCost };
      const totalLabor = nextServices.reduce((sum, s) => sum + s.cost, 0);
      return {
        ...prev,
        servicesList: nextServices,
        laborCost: totalLabor,
      };
    });
  };

  const handleUpdateServiceTechnicianInEdit = (
    index: number,
    tech: { id: string; name: string; phone: string } | null
  ) => {
    setEditForm((prev) => {
      const nextServices = [...prev.servicesList];
      nextServices[index] = {
        ...nextServices[index],
        technician: tech ? tech.name : undefined,
        technicianId: tech ? tech.id : undefined,
      };
      return {
        ...prev,
        servicesList: nextServices,
      };
    });
  };

  const handleUpdateServiceExternalInEdit = (
    index: number,
    updates: Partial<
      Pick<
        ServiceItem,
        | 'isExternal'
        | 'externalProvider'
        | 'externalPaymentReceiverType'
        | 'externalPaymentReceiverName'
      >
    >
  ) => {
    setEditForm((prev) => {
      const nextServices = [...prev.servicesList];
      const current = nextServices[index];
      if (!current) return prev;
      const merged: ServiceItem = {
        ...current,
        ...updates,
      };
      if (!merged.isExternal) {
        delete merged.externalProvider;
        delete merged.externalPaymentReceiverType;
        delete merged.externalPaymentReceiverName;
      } else if (!merged.externalPaymentReceiverType) {
        merged.externalPaymentReceiverType = 'PROVEEDOR_EXTERNO';
      }
      nextServices[index] = merged;
      return {
        ...prev,
        servicesList: nextServices,
      };
    });
  };

  const handleSaveEditOrder = (notifyWhatsApp: boolean) => {
    const isSeat = editForm.entryType === 'ASIENTO';
    if (isSeat) {
      if (!editForm.customerName.trim() || !editForm.model.trim()) {
        setEditOrderError('Por favor completa el nombre del cliente y el modelo de la moto.');
        return;
      }
      if (!editForm.seatIntakePhoto) {
        setEditOrderError('La foto de cómo se recibió el asiento es obligatoria.');
        return;
      }
      if (!editForm.reportedIssue.trim()) {
        setEditOrderError('Por favor ingresa la descripción del trabajo por hacerle al asiento.');
        return;
      }
    } else if (!editForm.customerName.trim() || !editForm.customerPhone.trim() || !editForm.plate.trim()) {
      setEditOrderError('Por favor completa nombre del cliente, teléfono de WhatsApp y placa de la moto.');
      return;
    }
    setEditOrderError(null);

    const normDoc = normalizeDoc(editForm.customerDocument);
    const normPhone = normalizePhoneDigits(editForm.customerPhone);
    const normName = normalizeText(editForm.customerName);
    const existedBefore =
      Boolean(editForm.customerId && customers.some((c) => c.id === editForm.customerId)) ||
      customers.some(
        (c) =>
          (normDoc && normalizeDoc(c.documentId) === normDoc) ||
          (normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone) ||
          normalizeText(c.name) === normName
      );

    const partsTotalUSD = editForm.selectedParts.reduce((sum, p) => sum + p.total, 0);
    const servicesTotalUSD = editForm.servicesList.length > 0
      ? editForm.servicesList.reduce((sum, s) => sum + s.cost, 0)
      : Number(editForm.laborCost || 0);

    const totalCostUSD = partsTotalUSD + servicesTotalUSD;
    const currentRate = settings.bcvRate;
    const totalCostBs = totalCostUSD * currentRate;

    const motorcycle: Motorcycle = isSeat
      ? {
          plate: 'ASIENTO',
          brand: '',
          model: editForm.model.trim(),
          year: 0,
          color: '',
          mileage: 0,
        }
      : {
          plate: editForm.plate.toUpperCase().trim(),
          brand: editForm.brand.trim() || 'Bera',
          model: editForm.model.trim() || 'SBR 150',
          year: Number(editForm.year),
          color: editForm.color.trim() || 'Negro',
          mileage: Number(editForm.mileage),
        };

    const assignedTechRecord = resolveTechnicianForOrder({
      assignedTechnicianId: editForm.assignedTechnicianId,
      assignedTechnician: editForm.assignedTechnician,
      assignedTechnicianPhone: editForm.assignedTechnicianPhone,
    });

    const coverPartsInEdit = editForm.selectedParts.filter((p) => isSeatCoverSaleItem(p));
    const coverRefPriceEdit =
      coverPartsInEdit.length > 0
        ? coverPartsInEdit.reduce((s, p) => s + p.total, 0)
        : isSeat
          ? totalCostUSD
          : 0;
    const builtCoverLaborEdit =
      isSeat || coverPartsInEdit.length > 0 || Boolean(editingOrder?.coverFabricationLabor)
        ? buildSeatCoverFabricationLabor({
            ...editForm.coverLabor,
            coverSalePriceUSD: coverRefPriceEdit,
          })
        : undefined;

    const updated = updateServiceOrder(editForm.id, {
      entryType: editForm.entryType,
      customerId: editForm.customerId || '',
      customerName: editForm.customerName.trim(),
      customerPhone: editForm.customerPhone.trim() || 'N/A',
      customerDocument: editForm.customerDocument.trim() || undefined,
      customerCity: editForm.customerCity.trim() || undefined,
      customerAddress: editForm.customerAddress.trim() || undefined,
      motorcycle,
      serviceType: editForm.serviceType,
      fuelLevel: editForm.fuelLevel,
      isWarranty: editForm.isWarranty,
      warrantyOriginalOrderNumber: editForm.isWarranty
        ? editForm.warrantyOriginalOrderNumber.trim() || ''
        : '',
      warrantyNotes: editForm.isWarranty ? editForm.warrantyNotes.trim() || '' : '',
      reportedIssue: editForm.reportedIssue.trim(),
      diagnosis: editForm.diagnosis.trim() || undefined,
      seatIntakePhoto: editForm.seatIntakePhoto
        ? normalizeImageUrl(editForm.seatIntakePhoto)
        : undefined,
      seatDeliveryPhoto: editForm.seatDeliveryPhoto
        ? normalizeImageUrl(editForm.seatDeliveryPhoto)
        : undefined,
      coverFabricationLabor: builtCoverLaborEdit,
      status: editForm.status,
      assignedTechnician: assignedTechRecord?.name || editForm.assignedTechnician.trim() || undefined,
      assignedTechnicianId: assignedTechRecord?.id || editForm.assignedTechnicianId || undefined,
      assignedTechnicianPhone: assignedTechRecord?.phone || editForm.assignedTechnicianPhone || undefined,
      estimatedDelivery: editForm.estimatedDelivery,
      partsUsed: editForm.selectedParts,
      servicesList: editForm.servicesList,
      laborCost: servicesTotalUSD,
      totalCost: totalCostUSD,
      totalCostBs,
      notes: editForm.notes.trim() || undefined,
    });

    const becameCulminada =
      editingOrder?.status !== 'CULMINADA' && editForm.status === 'CULMINADA';

    setIsEditModalOpen(false);
    setEditSuccessMessage(
      !existedBefore
        ? `¡Orden #${editForm.orderNumber} actualizada y cliente "${editForm.customerName.trim()}" guardado en la base de datos de clientes!`
        : becameCulminada
        ? `¡Orden #${editForm.orderNumber} marcada como CULMINADA y factura PDF generada!`
        : `¡Orden #${editForm.orderNumber} actualizada con éxito!`
    );
    setTimeout(() => setEditSuccessMessage(null), 4500);

    if (becameCulminada && updated) {
      downloadServiceOrderPDF(updated, settings, products).catch((err) =>
        console.warn('Error generando factura PDF al culminar orden:', err)
      );
    }

    if ((notifyWhatsApp || becameCulminada) && updated) {
      const { message, url } = buildServiceStatusWhatsAppMessage(updated, settings);
      const includePdf = updated.status === 'CULMINADA' || updated.status === 'ENTREGADA';
      setWhatsappModalData({
        title: becameCulminada
          ? `Orden #${updated.orderNumber} Culminada · Factura PDF lista`
          : `Actualización Orden #${updated.orderNumber} - Notificar WhatsApp`,
        message,
        url,
        phone: updated.customerPhone,
        recipientName: updated.customerName,
        ...(includePdf ? { serviceOrder: updated } : {}),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span
            className={`text-xs font-bold uppercase tracking-wider ${
              isLockedUpholstery ? 'text-purple-700' : 'text-amber-600'
            }`}
          >
            {isLockedMechanic
              ? 'Taller de Mecánica de Motos · Venezuela'
              : isLockedUpholstery
              ? 'Taller de Tapicería de Asientos · Venezuela'
              : 'Taller Mecánico y Tapicería en Venezuela'}
          </span>
          <h1 className="text-2xl font-bold font-display text-slate-900 mt-0.5 flex items-center gap-2.5">
            {isLockedUpholstery ? (
              <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 inline-flex items-center justify-center shrink-0">
                <Scissors className="w-4 h-4" />
              </span>
            ) : isLockedMechanic ? (
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </span>
            ) : null}
            <span>
              {isLockedMechanic
                ? 'Taller de Mecánica ($ y Bs)'
                : isLockedUpholstery
                ? 'Tapicería de Asientos de Motos ($ y Bs)'
                : 'Órdenes de Servicio y Reparaciones ($ y Bs)'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isLockedMechanic
              ? `Administra el ingreso de motocicletas, diagnósticos, repuestos, mano de obra y avisos por WhatsApp a tasa oficial BCV (Bs. ${rate.toFixed(2)}).`
              : isLockedUpholstery
              ? `Administra las órdenes de tapizado de asientos de motos, fotos Antes/Después, abonos y facturas PDF a tasa oficial BCV (Bs. ${rate.toFixed(2)}).`
              : `Registra motos, asigna repuestos y envía notificaciones por WhatsApp en cada fase a tasa oficial BCV (Bs. ${rate.toFixed(2)}).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {!isLockedUpholstery && (
            <>
              <button
                onClick={handleOpenQuickOrderModal}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Registrar trabajo rápido realizado fuera del taller sin ingreso formal"
              >
                <Zap className="w-4 h-4 text-slate-950" />
                <span>Orden Rápida (Fuera del Taller)</span>
              </button>
              <button
                onClick={() => handleOpenNewOrderModal('MOTOCICLETA')}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Ingresar Motocicleta al Taller</span>
              </button>
            </>
          )}

          {!isLockedMechanic && (
            <button
              onClick={() => {
                if (isLockedUpholstery) setActiveUpholsteryTab('asientos');
                handleOpenNewOrderModal('ASIENTO');
              }}
              className="px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Scissors className="w-4 h-4 text-purple-200" />
              <span>{isLockedUpholstery ? 'Ingresar Asiento a Tapicería' : 'Ingresar Asiento'}</span>
            </button>
          )}

          {isLockedUpholstery && (
            <button
              type="button"
              onClick={() => {
                setActiveUpholsteryTab('forros');
                setForroCreateSignal((n) => n + 1);
              }}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4 text-slate-950" />
              <span>Fabricar Solo Forro</span>
            </button>
          )}
        </div>
      </div>

      {/* Success Notification Toast */}
      {editSuccessMessage && (
        <div className="bg-emerald-500 text-slate-950 font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center justify-between text-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{editSuccessMessage}</span>
          </div>
          <button
            onClick={() => setEditSuccessMessage(null)}
            className="p-1 hover:bg-emerald-600/20 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workshop Section Tabs (Orders vs Motorcycles & History) */}
      {!isLockedUpholstery && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveWorkshopTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeWorkshopTab === 'orders'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Wrench className={`w-3.5 h-3.5 ${activeWorkshopTab === 'orders' ? 'text-amber-400' : 'text-slate-400'}`} />
            <span>Órdenes de Taller</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                activeWorkshopTab === 'orders'
                  ? 'bg-slate-800 text-amber-300'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {scopedServiceOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveWorkshopTab('motorcycles')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeWorkshopTab === 'motorcycles'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Bike className={`w-3.5 h-3.5 ${activeWorkshopTab === 'motorcycles' ? 'text-amber-400' : 'text-slate-400'}`} />
            <span>Motocicletas e Historial</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                activeWorkshopTab === 'motorcycles'
                  ? 'bg-slate-800 text-amber-300'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {unifiedMotorcycles.length}
            </span>
          </button>
        </div>
      )}

      {/* Upholstery Section Tabs (Tapizado de Asientos vs Fabricar Solo Forro) */}
      {isLockedUpholstery && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            type="button"
            onClick={() => setActiveUpholsteryTab('asientos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeUpholsteryTab === 'asientos'
                ? 'bg-purple-700 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Scissors className={`w-3.5 h-3.5 ${activeUpholsteryTab === 'asientos' ? 'text-purple-200' : 'text-slate-400'}`} />
            <span>Tapizado de Asientos</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                activeUpholsteryTab === 'asientos'
                  ? 'bg-purple-900/60 text-purple-100'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {seatOnlyOrdersCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveUpholsteryTab('forros')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeUpholsteryTab === 'forros'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Package className={`w-3.5 h-3.5 ${activeUpholsteryTab === 'forros' ? 'text-slate-950' : 'text-slate-400'}`} />
            <span>Fabricar Solo Forro</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                activeUpholsteryTab === 'forros'
                  ? 'bg-slate-950/15 text-slate-950'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {coverOnlyOrdersCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveUpholsteryTab('escandallo')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeUpholsteryTab === 'escandallo'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Layers
              className={`w-3.5 h-3.5 ${
                activeUpholsteryTab === 'escandallo' ? 'text-amber-300' : 'text-slate-400'
              }`}
            />
            <span>Insumos, Recetas y Lotes</span>
            <span
              className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                activeUpholsteryTab === 'escandallo'
                  ? 'bg-slate-800 text-amber-300'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {fichasForros.length}
            </span>
          </button>
        </div>
      )}

      {!isLockedUpholstery && activeWorkshopTab === 'motorcycles' ? (
        <WorkshopMotorcyclesPanel
          customers={customers}
          serviceOrders={serviceOrders}
          settings={settings}
          products={products}
          onAddCustomer={addCustomer}
          onUpsertMotorcycle={upsertCustomerMotorcycle}
          onDeleteMotorcycle={deleteCustomerMotorcycle}
          onOpenHistory={(record) => setHistoryModalPlate(record.normPlate)}
          onCreateOrderForMoto={handleStartNewOrderForMoto}
          editingRecordExternal={editingMotoFromHistory}
          onClearExternalEdit={() => setEditingMotoFromHistory(null)}
        />
      ) : isLockedUpholstery && activeUpholsteryTab === 'forros' ? (
        <SeatCoverOrdersPanel openCreateSignal={forroCreateSignal} />
      ) : isLockedUpholstery && activeUpholsteryTab === 'escandallo' ? (
        <SeatCoverCostingPanel />
      ) : (
        <>
      {/* Filter and Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                isLockedUpholstery
                  ? 'Buscar por cliente, modelo de moto/asiento, número de orden o tapicero...'
                  : 'Buscar por placa (ej. AE8C90G), cliente, número de orden, modelo o mecánico...'
              }
              className={`w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden ${
                isLockedUpholstery ? 'focus:border-purple-500' : 'focus:border-amber-500'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!lockedEntryType && (
              <select
                value={entryTypeFilter}
                onChange={(e) => setEntryTypeFilter(e.target.value as 'all' | ServiceOrderEntryType)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800"
              >
                <option value="all">Motocicletas y Asientos</option>
                <option value="MOTOCICLETA">Solo Motocicletas</option>
                <option value="ASIENTO">Solo Asientos</option>
              </select>
            )}

            {!isLockedUpholstery && (
              <select
                value={quickOrderFilter}
                onChange={(e) => setQuickOrderFilter(e.target.value as 'all' | 'workshop' | 'quick')}
                className="text-xs p-2 rounded-lg border border-amber-200 bg-amber-50/70 font-semibold text-amber-950"
              >
                <option value="all">En Taller y Rápidas</option>
                <option value="workshop">Solo en Taller</option>
                <option value="quick">Solo Rápidas (Fuera)</option>
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="all">Todos los estados</option>
              <option value="CREADA">1. Creada / En Espera</option>
              <option value="EN_PROCESO">2. En Proceso</option>
              <option value="CULMINADA">3. Culminada / Lista</option>
              <option value="ENTREGADA">4. Entregada</option>
            </select>

            {!isLockedUpholstery && (
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
              >
                <option value="all">Todos los trabajos</option>
                {(isLockedMechanic ? mechanicServiceTypes : serviceTypes).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as 'all' | ServiceOrderPaymentStatus)}
              className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-800"
            >
              <option value="all">Todos los pagos</option>
              <option value="PENDIENTE">Pendiente de Pago</option>
              <option value="ABONO">Con Abono Parcial</option>
              <option value="PAGADO">Pagado Total</option>
            </select>
          </div>
        </div>

        {/* Compact Payment Overview Strip */}
        {scopedServiceOrders.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPaymentFilter(paymentFilter === 'PENDIENTE' ? 'all' : 'PENDIENTE')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                  paymentFilter === 'PENDIENTE'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pendientes: {paymentOverview.pendingCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentFilter(paymentFilter === 'ABONO' ? 'all' : 'ABONO')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                  paymentFilter === 'ABONO'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Con Abono: {paymentOverview.abonoCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentFilter(paymentFilter === 'PAGADO' ? 'all' : 'PAGADO')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                  paymentFilter === 'PAGADO'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pagadas Total: {paymentOverview.paidCount}</span>
              </button>
              {totalWarrantyOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={() => setWarrantyOnlyFilter((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                    warrantyOnlyFilter
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Garantías: {totalWarrantyOrdersCount}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
              <span className="text-emerald-700 font-bold">
                Cobrado: {formatUSD(paymentOverview.totalCollectedUSD)}
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-amber-700 font-bold">
                Por Cobrar: {formatUSD(paymentOverview.totalRemainingUSD)} ({formatBs(paymentOverview.totalRemainingUSD * rate)})
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Orders List / Cards */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-xs">
            {scopedServiceOrders.length === 0 ? (
              <div className="space-y-3">
                {isLockedUpholstery ? (
                  <Scissors className="w-10 h-10 text-purple-300 mx-auto" />
                ) : (
                  <Wrench className="w-10 h-10 text-slate-300 mx-auto" />
                )}
                <p className="text-sm font-semibold text-slate-700">
                  {isLockedMechanic
                    ? 'No hay órdenes en el Taller de Mecánica'
                    : isLockedUpholstery
                    ? 'No hay órdenes en el Taller de Tapicería de Asientos'
                    : 'No hay órdenes de servicio en el taller'}
                </p>
                <p className="text-slate-400 max-w-sm mx-auto">
                  {isLockedMechanic
                    ? 'Registra el ingreso de una motocicleta para controlar diagnósticos, repuestos, mano de obra y avisos por WhatsApp.'
                    : isLockedUpholstery
                    ? 'Registra un asiento para llevar control de fotos Antes/Después, trabajo de tapicería, abonos y factura de entrega.'
                    : 'Las nuevas órdenes que registres quedarán guardadas permanentemente en el servidor.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {!isLockedUpholstery && (
                    <button
                      onClick={() => handleOpenNewOrderModal('MOTOCICLETA')}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs transition-colors shadow-xs cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Ingresar Motocicleta</span>
                    </button>
                  )}
                  {!isLockedMechanic && (
                    <button
                      onClick={() => handleOpenNewOrderModal('ASIENTO')}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg text-xs transition-colors shadow-xs cursor-pointer"
                    >
                      <Scissors className="w-4 h-4" />
                      <span>{isLockedUpholstery ? 'Ingresar Asiento a Tapicería' : 'Ingresar Asiento'}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              'No se encontraron órdenes de servicio con los filtros aplicados.'
            )}
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isSeatOrder = order.entryType === 'ASIENTO';
            const isQuickOrder = Boolean(order.isQuickOrder) && !isSeatOrder;
            const isUpholstery = isSeatOrder || order.serviceType === 'Tapicería y Asientos';
            const orderRate = order.bcvRate || rate;
            const totalBs = order.totalCostBs || order.totalCost * orderRate;
            const paySummary = getServiceOrderPaymentSummary(order, orderRate);
            const hasRealQuickPlate =
              isQuickOrder &&
              Boolean(order.motorcycle.plate) &&
              !['RÁPIDA', 'RAPIDA', 'N/A', 'SIN PLACA'].includes(order.motorcycle.plate.trim().toUpperCase());

            return (
              <div
                key={order.id}
                className={`bg-white rounded-xl border p-5 shadow-2xs transition-colors ${
                  isSeatOrder
                    ? 'border-purple-200 hover:border-purple-300'
                    : isQuickOrder
                    ? 'border-amber-300 hover:border-amber-400 bg-amber-50/10'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                  {/* Left: Plate / Seat / Quick Badge & Customer */}
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isUpholstery
                          ? 'bg-purple-100 text-purple-700'
                          : isQuickOrder
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isUpholstery ? (
                        <Scissors className="w-5 h-5" />
                      ) : isQuickOrder ? (
                        <Zap className="w-5 h-5" />
                      ) : (
                        <Wrench className="w-5 h-5" />
                      )}
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isSeatOrder ? (
                          <span className="font-mono font-bold text-xs bg-purple-700 text-white px-2.5 py-0.5 rounded uppercase tracking-wide">
                            ASIENTO
                          </span>
                        ) : isQuickOrder ? (
                          <>
                            <span className="inline-flex items-center gap-1 font-bold text-[11px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded uppercase tracking-wide">
                              <Zap className="w-3 h-3" />
                              <span>RÁPIDA · FUERA DEL TALLER</span>
                            </span>
                            {hasRealQuickPlate && (
                              <span className="font-mono font-bold text-xs bg-slate-900 text-white px-2 py-0.5 rounded">
                                {order.motorcycle.plate}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="font-mono font-bold text-sm bg-slate-900 text-white px-2 py-0.5 rounded">
                            {order.motorcycle.plate}
                          </span>
                        )}
                        <span className="font-bold text-slate-900 text-sm">
                          {isSeatOrder
                            ? `Modelo: ${order.motorcycle.model}`
                            : isQuickOrder
                            ? [order.motorcycle.brand, order.motorcycle.model]
                                .filter((s) => s && s !== 'Atención Rápida' && s !== 'N/A')
                                .join(' ') || 'Moto (Atención Rápida)'
                            : `${order.motorcycle.brand} ${order.motorcycle.model}${order.motorcycle.year ? ` (${order.motorcycle.year})` : ''}`}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-xs text-slate-500 font-mono">{order.orderNumber}</span>
                        {order.isWarranty && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-bold shadow-2xs"
                            title={
                              order.warrantyOriginalOrderNumber
                                ? `Garantía de trabajo anterior (${order.warrantyOriginalOrderNumber})`
                                : 'Ingreso por garantía de trabajo anterior'
                            }
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>
                              GARANTÍA
                              {order.warrantyOriginalOrderNumber
                                ? ` · ${order.warrantyOriginalOrderNumber}`
                                : ''}
                            </span>
                          </span>
                        )}
                        {paySummary.paymentStatus === 'PAGADO' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>PAGADO TOTAL</span>
                          </span>
                        ) : paySummary.paymentStatus === 'ABONO' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-bold">
                            <Wallet className="w-3 h-3" />
                            <span>
                              ABONÓ {formatUSD(paySummary.paidUSD)} · Resta {formatUSD(paySummary.remainingUSD)}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                            <Clock className="w-3 h-3" />
                            <span>PENDIENTE DE PAGO</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                        <span className="font-semibold text-slate-700">{order.customerName}</span>
                        {order.customerPhone && order.customerPhone !== 'N/A' && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{order.customerPhone}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>Tipo: <strong className={isSeatOrder ? 'text-purple-700' : 'text-slate-700'}>{order.serviceType}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Status Switcher & WhatsApp Notify */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                      <button
                        onClick={() => handleUpdateStatus(order, 'CREADA')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          order.status === 'CREADA'
                            ? 'bg-amber-500 text-slate-950 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Marcar como En Espera"
                      >
                        En Espera
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(order, 'EN_PROCESO')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          order.status === 'EN_PROCESO'
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Marcar como En Proceso (Notifica al cliente)"
                      >
                        En Proceso
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(order, 'CULMINADA')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          order.status === 'CULMINADA'
                            ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Marcar como Culminada (Notifica al cliente que está lista)"
                      >
                        Culminada
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(order, 'ENTREGADA')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          order.status === 'ENTREGADA'
                            ? 'bg-slate-800 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Marcar como Entregada"
                      >
                        Entregada
                      </button>
                    </div>

                    <button
                      onClick={() =>
                        handleOpenPaymentModal(
                          order,
                          paySummary.paymentStatus === 'PAGADO' ? 'ABONO' : 'ABONO'
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors ${
                        paySummary.paymentStatus === 'PAGADO'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                      title="Registrar abono parcial, marcar como pagado total o ver historial de pagos"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>
                        {paySummary.paymentStatus === 'PAGADO'
                          ? 'Pagos (Pagado)'
                          : paySummary.paymentStatus === 'ABONO'
                          ? 'Abonar / Liquidar'
                          : 'Registrar Abono / Pago'}
                      </span>
                    </button>

                    {!isSeatOrder && !isLockedUpholstery && isRealMotorcyclePlate(order.motorcycle.plate) && (() => {
                      const normP = normalizeMotorcyclePlate(order.motorcycle.plate);
                      const motoRec = motorcycleByNormPlate.get(normP);
                      const visits = motoRec?.totalVisits || 1;
                      return (
                        <button
                          type="button"
                          onClick={() => setHistoryModalPlate(normP)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold shadow-2xs cursor-pointer transition-colors"
                          title="Ver ficha técnica e historial completo de trabajos realizados a esta motocicleta"
                        >
                          <History className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Historial Moto ({visits})</span>
                        </button>
                      );
                    })()}

                    <button
                      onClick={() => handleOpenEditModal(order)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors"
                      title="Editar orden: agregar repuestos o servicios a la orden guardada"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar Orden</span>
                    </button>

                    <button
                      onClick={() => {
                        downloadServiceOrderPDF(order, settings, products).catch((err) =>
                          console.warn('Error descargando factura PDF:', err)
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors"
                      title="Descargar Factura PDF con fotos de repuestos, antes/después de tapicería, datos de pago y QR Pago Móvil"
                    >
                      <FileDown className="w-3.5 h-3.5 text-amber-400" />
                      <span>Factura PDF (QR)</span>
                    </button>

                    {order.assignedTechnician && (
                      <button
                        onClick={() => {
                          const techRecord = resolveTechnicianForOrder(order);
                          const { message, url } = buildTechnicianAssignedOrderWhatsAppMessage(
                            order,
                            techRecord || {
                              name: order.assignedTechnician || 'Técnico',
                              phone: order.assignedTechnicianPhone || '',
                              commissionRate: 0,
                              specialty: order.serviceType,
                            },
                            settings
                          );
                          setWhatsappModalData({
                            title: `Notificar Técnico · Orden #${order.orderNumber}`,
                            message,
                            url,
                            phone: techRecord?.phone || order.assignedTechnicianPhone || '',
                            recipientName: techRecord?.name || order.assignedTechnician || 'Técnico',
                            isTechnician: true,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-amber-100 text-slate-800 border border-slate-200 hover:border-amber-300 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                        title="Enviar detalles del trabajo asignado por WhatsApp al técnico"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-600" />
                        <span>Notificar Técnico</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        const { message, url } = buildServiceStatusWhatsAppMessage(order, settings);
                        const includePdf = order.status === 'CULMINADA' || order.status === 'ENTREGADA';
                        setWhatsappModalData({
                          title: includePdf
                            ? `Factura PDF y Notificación #${order.orderNumber}`
                            : `Notificación WhatsApp #${order.orderNumber}`,
                          message,
                          url,
                          phone: order.customerPhone,
                          recipientName: order.customerName,
                          ...(includePdf ? { serviceOrder: order } : {}),
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                      title={
                        order.status === 'CULMINADA' || order.status === 'ENTREGADA'
                          ? 'Enviar factura PDF (con QR) y notificación al WhatsApp del cliente'
                          : 'Enviar estado actual al WhatsApp del cliente'
                      }
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>
                        {order.status === 'CULMINADA' || order.status === 'ENTREGADA'
                          ? 'Enviar Factura WhatsApp'
                          : 'Notificar WhatsApp'}
                      </span>
                    </button>

                    {confirmDeleteId === order.id ? (
                      <div className="flex items-center gap-1 bg-red-50 border border-red-200 p-1 rounded-lg">
                        <span className="text-[10px] text-red-700 font-semibold px-1">¿Eliminar?</span>
                        <button
                          onClick={() => {
                            deleteServiceOrder(order.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-bold cursor-pointer"
                        >
                          Sí
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 text-slate-500 hover:text-slate-700 text-[11px] rounded cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(order.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        title="Eliminar orden de servicio"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Details grid with USD and Bs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {isSeatOrder ? 'Descripción del Trabajo al Asiento' : 'Motivo / Falla Reportada'}
                    </span>
                    <p className="text-slate-800 font-medium mt-0.5">{order.reportedIssue}</p>
                    {order.isWarranty && (
                      <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px]">
                        <div className="flex items-center gap-1 font-bold">
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>
                            Garantía de trabajo anterior
                            {order.warrantyOriginalOrderNumber ? ` (${order.warrantyOriginalOrderNumber})` : ''}
                          </span>
                        </div>
                        {order.warrantyNotes && (
                          <p className="text-indigo-800 mt-0.5">{order.warrantyNotes}</p>
                        )}
                      </div>
                    )}
                    {order.diagnosis && (
                      <p className="text-slate-600 mt-1 italic">
                        <strong className="not-italic text-slate-700">Obs: </strong>{order.diagnosis}
                      </p>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {isSeatOrder
                        ? 'Datos del Asiento'
                        : isQuickOrder
                        ? 'Modalidad · Atención Rápida'
                        : 'Datos Técnicos & Moto'}
                    </span>
                    {isSeatOrder ? (
                      <>
                        <p className="text-slate-700 mt-0.5 font-semibold">
                          Modelo de Moto: <span className="text-slate-950">{order.motorcycle.model}</span>
                        </p>
                        {order.estimatedDelivery && (
                          <p className="text-slate-600 mt-0.5">Entrega estimada: {order.estimatedDelivery}</p>
                        )}
                      </>
                    ) : isQuickOrder ? (
                      <>
                        <p className="text-amber-800 mt-0.5 font-semibold">
                          Atendido fuera del taller (sin ingreso formal)
                        </p>
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          Fecha:{' '}
                          {new Date(order.createdAt).toLocaleString('es-VE', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-slate-600 mt-0.5">Color: {order.motorcycle.color} · Gas: {order.fuelLevel}</p>
                        <p className="text-slate-600">Km: {order.motorcycle.mileage.toLocaleString()} km</p>
                      </>
                    )}
                    <p className="text-slate-600 mt-0.5 font-medium">
                      Técnico: <strong className="text-slate-900">{order.assignedTechnician || 'Por asignar'}</strong>
                      {(() => {
                        const t = resolveTechnicianForOrder(order);
                        const ph = t?.phone || order.assignedTechnicianPhone;
                        return ph ? <span className="text-slate-400 font-mono text-[11px] ml-1">({ph})</span> : null;
                      })()}
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>Mano de Obra / Servicios:</span>
                        <span className="font-mono">{formatUSD(order.laborCost)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500 text-[11px]">
                        <span>Repuestos ({order.partsUsed.length}):</span>
                        <span className="font-mono">
                          {formatUSD(order.partsUsed.reduce((s, p) => s + p.total, 0))}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 mt-2 space-y-1">
                      <div className="flex justify-between items-baseline font-bold text-slate-900">
                        <span>Total USD:</span>
                        <span className="font-mono text-sm tabular-nums text-slate-950">
                          {formatUSD(order.totalCost)}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline text-[11px] text-emerald-700 font-semibold">
                        <span>Equiv. Bs (BCV):</span>
                        <span className="font-mono">{formatBs(totalBs)}</span>
                      </div>

                      {/* Payment Status Breakdown inside card */}
                      <div
                        className={`mt-2 pt-2 border-t text-[11px] space-y-0.5 ${
                          paySummary.paymentStatus === 'PAGADO'
                            ? 'border-emerald-200'
                            : paySummary.paymentStatus === 'ABONO'
                            ? 'border-blue-200'
                            : 'border-slate-200'
                        }`}
                      >
                        {paySummary.paymentStatus === 'PAGADO' ? (
                          <div className="flex items-center justify-between font-bold text-emerald-700">
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pagado en su totalidad</span>
                            </span>
                            <span className="font-mono">{formatUSD(paySummary.paidUSD)}</span>
                          </div>
                        ) : paySummary.paymentStatus === 'ABONO' ? (
                          <>
                            <div className="flex justify-between text-blue-700 font-semibold">
                              <span>Total Abonado ({paySummary.paymentsCount}):</span>
                              <span className="font-mono">
                                {formatUSD(paySummary.paidUSD)} ({formatBs(paySummary.paidBs)})
                              </span>
                            </div>
                            <div className="flex justify-between text-amber-800 font-bold">
                              <span>Saldo Restante:</span>
                              <span className="font-mono">
                                {formatUSD(paySummary.remainingUSD)} ({formatBs(paySummary.remainingBs)})
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center justify-between text-rose-700 font-semibold">
                            <span>Estado de Pago:</span>
                            <span>Pendiente por pagar</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cortador, Cosedor y Costo del Forro en Órdenes de Tapicería de Asientos */}
                {(isSeatOrder || order.coverFabricationLabor) && (
                  <div className="mt-3.5">
                    {order.coverFabricationLabor ? (
                      <SeatCoverLaborSummaryBadge
                        labor={order.coverFabricationLabor}
                        bcvRate={rate}
                        coverSalePriceUSD={
                          order.partsUsed.filter((p) => isSeatCoverSaleItem(p)).reduce((s, p) => s + p.total, 0) ||
                          order.coverFabricationLabor.coverSalePriceUSD ||
                          order.totalCost
                        }
                        onEditClick={() => handleOpenEditModal(order)}
                      />
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 text-xs">
                        <span className="text-amber-900 font-semibold flex items-center gap-1.5">
                          <Scissors className="w-3.5 h-3.5 text-amber-600" />
                          Sin cortador / cosedor asignado en el costo del forro
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(order)}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          Asignar corte y costura
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Before & After Photos Strip (Intake & Delivery) */}
                {(isSeatOrder || order.seatIntakePhoto || order.seatDeliveryPhoto) && (
                  <div className="mt-4 pt-3.5 border-t border-purple-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" />
                        <span>
                          {isSeatOrder
                            ? 'Registro Fotográfico del Asiento (Antes vs. Después)'
                            : 'Registro Fotográfico del Taller (Antes vs. Después)'}
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Foto del Antes / Recibo */}
                      <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-2.5 space-y-2">
                        <div className="flex items-center gap-3">
                          {uploadingPhotoSlot?.orderId === order.id &&
                          uploadingPhotoSlot.field === 'seatIntakePhoto' ? (
                            <div className="w-24 h-20 rounded-lg border border-purple-200 bg-white flex flex-col items-center justify-center gap-1 shrink-0 text-purple-700">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span className="text-[10px] font-semibold">Subiendo...</span>
                            </div>
                          ) : order.seatIntakePhoto ? (
                            <OrderPhotoThumbnail
                              url={order.seatIntakePhoto}
                              alt="Foto del antes"
                              title="Clic para ampliar foto del antes"
                              borderClass="border-purple-200"
                              onClick={() =>
                                setLightboxPhoto({
                                  src: normalizeImageUrl(order.seatIntakePhoto!),
                                  title: `Foto del Antes · ${isSeatOrder ? 'Asiento' : 'Taller'} (${order.motorcycle.model})`,
                                  subtitle: `Orden #${order.orderNumber} · Cliente: ${order.customerName}`,
                                })
                              }
                            />
                          ) : (
                            <div className="w-24 h-20 rounded-lg border border-dashed border-purple-300 bg-white flex items-center justify-center shrink-0">
                              <Camera className="w-5 h-5 text-purple-400" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 text-xs space-y-1.5">
                            <div>
                              <span className="font-bold text-slate-900 block">Antes (Cómo se Recibió)</span>
                              <span className="text-[11px] text-slate-500 block mt-0.5">
                                {order.seatIntakePhoto
                                  ? 'Foto de entrada guardada. Toca la imagen para ver en grande.'
                                  : 'Pendiente por subir foto o pegar enlace Drive.'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] cursor-pointer transition-colors shadow-2xs">
                                <Upload className="w-3 h-3" />
                                <span>
                                  {order.seatIntakePhoto ? 'Subir nueva' : 'Subir foto'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    handleQuickUploadSeatPhoto(order, 'seatIntakePhoto', file);
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickPhotoLinkEditor(
                                    quickPhotoLinkEditor?.orderId === order.id &&
                                      quickPhotoLinkEditor?.field === 'seatIntakePhoto'
                                      ? null
                                      : {
                                          orderId: order.id,
                                          field: 'seatIntakePhoto',
                                          url: order.seatIntakePhoto || '',
                                        }
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-blue-50 border border-purple-200 text-blue-700 font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                <Link2 className="w-3 h-3" />
                                <span>Link Drive</span>
                              </button>
                            </div>
                          </div>
                        </div>
                        {quickPhotoLinkEditor?.orderId === order.id &&
                          quickPhotoLinkEditor.field === 'seatIntakePhoto' && (
                            <div className="pt-1.5 border-t border-purple-200/70 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="url"
                                  value={quickPhotoLinkEditor.url}
                                  onChange={(e) =>
                                    setQuickPhotoLinkEditor((prev) =>
                                      prev ? { ...prev, url: e.target.value, error: undefined } : null
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleQuickSavePhotoLink(order);
                                    }
                                  }}
                                  placeholder="Pega link de Google Drive o URL..."
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-[11px] text-slate-800 focus:outline-hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleQuickSavePhotoLink(order)}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                                >
                                  Guardar
                                </button>
                              </div>
                              {quickPhotoLinkEditor.error && (
                                <p className="text-[10px] text-rose-700 font-semibold">
                                  {quickPhotoLinkEditor.error}
                                </p>
                              )}
                            </div>
                          )}
                      </div>

                      {/* Foto del Después / Entrega */}
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 space-y-2">
                        <div className="flex items-center gap-3">
                          {uploadingPhotoSlot?.orderId === order.id &&
                          uploadingPhotoSlot.field === 'seatDeliveryPhoto' ? (
                            <div className="w-24 h-20 rounded-lg border border-emerald-200 bg-white flex flex-col items-center justify-center gap-1 shrink-0 text-emerald-700">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span className="text-[10px] font-semibold">Subiendo...</span>
                            </div>
                          ) : order.seatDeliveryPhoto ? (
                            <OrderPhotoThumbnail
                              url={order.seatDeliveryPhoto}
                              alt="Foto del después"
                              title="Clic para ampliar foto del después"
                              borderClass="border-emerald-300"
                              onClick={() =>
                                setLightboxPhoto({
                                  src: normalizeImageUrl(order.seatDeliveryPhoto!),
                                  title: `Foto del Después · ${isSeatOrder ? 'Asiento' : 'Taller'} (${order.motorcycle.model})`,
                                  subtitle: `Orden #${order.orderNumber} · Cliente: ${order.customerName}`,
                                })
                              }
                            />
                          ) : (
                            <div className="w-24 h-20 rounded-lg border border-dashed border-emerald-300 bg-white flex items-center justify-center shrink-0">
                              <Camera className="w-5 h-5 text-emerald-400" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 text-xs space-y-1.5">
                            <div>
                              <span className="font-bold text-slate-900 block">Después (Cómo se Entregó)</span>
                              <span className="text-[11px] text-slate-500 block">
                                {order.seatDeliveryPhoto
                                  ? 'Foto de entrega guardada. Toca la imagen para ver en grande.'
                                  : 'Pendiente por subir foto o pegar enlace Drive.'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer transition-colors shadow-2xs">
                                <Upload className="w-3 h-3" />
                                <span>
                                  {order.seatDeliveryPhoto ? 'Subir nueva' : 'Subir foto'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    handleQuickUploadSeatPhoto(order, 'seatDeliveryPhoto', file);
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickPhotoLinkEditor(
                                    quickPhotoLinkEditor?.orderId === order.id &&
                                      quickPhotoLinkEditor?.field === 'seatDeliveryPhoto'
                                      ? null
                                      : {
                                          orderId: order.id,
                                          field: 'seatDeliveryPhoto',
                                          url: order.seatDeliveryPhoto || '',
                                        }
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-blue-50 border border-emerald-300 text-blue-700 font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                <Link2 className="w-3 h-3" />
                                <span>Link Drive</span>
                              </button>
                            </div>
                          </div>
                        </div>
                        {quickPhotoLinkEditor?.orderId === order.id &&
                          quickPhotoLinkEditor.field === 'seatDeliveryPhoto' && (
                            <div className="pt-1.5 border-t border-emerald-200/70 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="url"
                                  value={quickPhotoLinkEditor.url}
                                  onChange={(e) =>
                                    setQuickPhotoLinkEditor((prev) =>
                                      prev ? { ...prev, url: e.target.value, error: undefined } : null
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleQuickSavePhotoLink(order);
                                    }
                                  }}
                                  placeholder="Pega link de Google Drive o URL..."
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-[11px] text-slate-800 focus:outline-hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleQuickSavePhotoLink(order)}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                                >
                                  Guardar
                                </button>
                              </div>
                              {quickPhotoLinkEditor.error && (
                                <p className="text-[10px] text-rose-700 font-semibold">
                                  {quickPhotoLinkEditor.error}
                                </p>
                              )}
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Items & Services Breakdown Row */}
                {(order.partsUsed.length > 0 || (order.servicesList && order.servicesList.length > 0)) && (
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                    {order.servicesList && order.servicesList.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">
                          Servicios ({order.servicesList.length}):
                        </span>
                        {order.servicesList.map((srv, sIdx) => (
                          <span
                            key={sIdx}
                            className={`inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                              srv.isExternal
                                ? 'bg-sky-50 text-sky-900 border-sky-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            <Wrench
                              className={`w-3 h-3 shrink-0 ${
                                srv.isExternal ? 'text-sky-600' : 'text-amber-600'
                              }`}
                            />
                            {srv.isExternal && (
                              <span className="px-1 py-px rounded bg-sky-200/80 text-sky-900 text-[9px] font-bold uppercase tracking-wide">
                                Externo
                              </span>
                            )}
                            <span>
                              {srv.name} ({formatUSD(srv.cost)})
                            </span>
                            {srv.isExternal ? (
                              <span className="text-sky-700 font-semibold">
                                · Recibió pago: {formatExternalServicePaymentReceiver(srv)}
                              </span>
                            ) : (
                              srv.technician && (
                                <span className="text-amber-700 font-semibold">
                                  · {srv.technician}
                                </span>
                              )
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {order.partsUsed.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">
                          Repuestos ({order.partsUsed.length}):
                        </span>
                        {order.partsUsed.map((part, pIdx) => (
                          <span
                            key={pIdx}
                            className="inline-flex items-center gap-1 bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded text-[11px] font-medium"
                          >
                            <Boxes className="w-3 h-3 text-slate-500" />
                            <span>{part.quantity}x {part.name} ({formatUSD(part.total)})</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
        </>
      )}

      {/* Modal: Ingresar Nueva Orden de Taller (Motocicleta o Asiento) */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <div
              className={`p-4 sm:p-5 text-white flex items-center justify-between ${
                orderForm.entryType === 'ASIENTO' ? 'bg-purple-900' : 'bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {orderForm.entryType === 'ASIENTO' ? (
                  <Scissors className="w-5 h-5 text-purple-200" />
                ) : (
                  <Wrench className="w-5 h-5 text-amber-400" />
                )}
                <h3 className="font-bold text-sm font-display">
                  {orderForm.entryType === 'ASIENTO'
                    ? 'Ingreso de Asiento al Taller (Tapicería)'
                    : 'Ingreso de Motocicleta al Taller (Venezuela)'}
                </h3>
              </div>
              <button
                onClick={() => setIsNewOrderModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Entry Type Switcher (only shown when view is not locked to a single workshop) */}
              {!lockedEntryType && (
                <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => handleSwitchNewOrderEntryType('MOTOCICLETA')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      orderForm.entryType === 'MOTOCICLETA'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Wrench className={`w-4 h-4 ${orderForm.entryType === 'MOTOCICLETA' ? 'text-amber-400' : ''}`} />
                    <span>Ingresar Motocicleta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchNewOrderEntryType('ASIENTO')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      orderForm.entryType === 'ASIENTO'
                        ? 'bg-purple-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Scissors className={`w-4 h-4 ${orderForm.entryType === 'ASIENTO' ? 'text-purple-200' : ''}`} />
                    <span>Ingresar Asiento</span>
                  </button>
                </div>
              )}

              {newOrderError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-2 text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{newOrderError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewOrderError(null)}
                    className="p-0.5 hover:bg-rose-100 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Customer section */}
              <div className="pb-4 border-b border-slate-200">
                <ServiceCustomerSelector
                  customers={customers}
                  mode={newCustomerMode}
                  onModeChange={setNewCustomerMode}
                  defaultCity={settings.city}
                  phoneRequired={orderForm.entryType !== 'ASIENTO'}
                  value={{
                    customerId: orderForm.customerId,
                    customerName: orderForm.customerName,
                    customerPhone: orderForm.customerPhone,
                    customerDocument: orderForm.customerDocument,
                    customerCity: orderForm.customerCity,
                    customerAddress: orderForm.customerAddress,
                  }}
                  onChange={(next) =>
                    setOrderForm((prev) => ({
                      ...prev,
                      customerId: next.customerId,
                      customerName: next.customerName,
                      customerPhone: next.customerPhone,
                      customerDocument: next.customerDocument,
                      customerCity: next.customerCity,
                      customerAddress: next.customerAddress,
                    }))
                  }
                />
              </div>

              {orderForm.entryType === 'ASIENTO' ? (
                <>
                  {/* Seat-only streamlined form */}
                  <div className="space-y-4 pb-4 border-b border-slate-200">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">
                        Modelo de la Moto *
                      </label>
                      <input
                        type="text"
                        required
                        value={orderForm.model}
                        onChange={(e) => setOrderForm({ ...orderForm, model: e.target.value })}
                        placeholder="Ej. Bera SBR 150, Empire Horse, Yamaha FZ, TX 200..."
                        className="w-full p-2.5 rounded-lg border border-purple-200 bg-purple-50/30 focus:bg-white focus:outline-hidden focus:border-purple-500 text-sm font-semibold text-slate-900"
                      />
                    </div>

                    {/* Seat Photos (Intake mandatory, Delivery optional) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <SeatPhotoUploader
                        label="Foto de cómo se recibió el asiento *"
                        helperText="Obligatoria para crear la orden de asiento."
                        required={true}
                        accent="purple"
                        value={orderForm.seatIntakePhoto}
                        onChange={(dataUrl) => {
                          setNewOrderError(null);
                          setOrderForm((prev) => ({ ...prev, seatIntakePhoto: dataUrl }));
                        }}
                        onPreview={(src, title) => setLightboxPhoto({ src, title })}
                      />
                      <SeatPhotoUploader
                        label="Foto de cómo se entregó el asiento"
                        helperText="Puedes subirla ahora o cuando entregues el asiento."
                        required={false}
                        accent="emerald"
                        value={orderForm.seatDeliveryPhoto}
                        onChange={(dataUrl) =>
                          setOrderForm((prev) => ({ ...prev, seatDeliveryPhoto: dataUrl }))
                        }
                        onPreview={(src, title) => setLightboxPhoto({ src, title })}
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 mb-1">
                        Descripción del trabajo por hacerle *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={orderForm.reportedIssue}
                        onChange={(e) => setOrderForm({ ...orderForm, reportedIssue: e.target.value })}
                        placeholder="Ej. Retapizado completo en cuero antiresbalante negro con costura roja, cambio de espuma delantera..."
                        className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-purple-500 text-xs"
                      />
                    </div>

                    {/* Main optional technician for the seat order */}
                    <div className="pt-1">
                      <ServiceTechnicianSelector
                        technicians={technicians}
                        selectedId={orderForm.assignedTechnicianId}
                        selectedName={orderForm.assignedTechnician}
                        selectedPhone={orderForm.assignedTechnicianPhone}
                        onChange={(next) => {
                          setOrderForm((prev) => ({
                            ...prev,
                            assignedTechnicianId: next.id,
                            assignedTechnician: next.name,
                            assignedTechnicianPhone: next.phone,
                          }));
                          setNewServiceTech(next.name);
                          setNewServiceTechId(next.id);
                        }}
                        onOpenCreateTech={(prefill) =>
                          handleOpenCreateTechModal({ kind: 'create-order' }, prefill)
                        }
                        onOpenEditTech={(tech) => handleOpenEditTechModal(tech, 'create')}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
              {/* Motorcycle Section */}
              <div className="space-y-3 pb-3 border-b border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-amber-600" />
                    <span>Ficha Técnica de la Motocicleta</span>
                  </h4>
                  <span className="text-[10px] text-slate-500">
                    Al guardar la orden, esta moto queda registrada bajo su cliente
                  </span>
                </div>

                {/* Saved motorcycles for selected customer */}
                {selectedCustomerMotorcycles.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1">
                      <Bike className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        Motos registradas de este cliente ({selectedCustomerMotorcycles.length}) · Clic para cargar
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCustomerMotorcycles.map((rec) => {
                        const isSelected =
                          normalizeMotorcyclePlate(orderForm.plate) === rec.normPlate;
                        return (
                          <div
                            key={rec.key}
                            className={`inline-flex items-center rounded-lg border overflow-hidden ${
                              isSelected
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-800 border-amber-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleApplyMotorcycleToOrderForm(rec)}
                              className="px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                            >
                              <span
                                className={`font-mono font-extrabold ${
                                  isSelected ? 'text-amber-400' : 'text-slate-950'
                                }`}
                              >
                                {rec.plate}
                              </span>
                              <span>
                                {[rec.brand, rec.model].filter(Boolean).join(' ') || 'Moto'}
                              </span>
                              <span className="text-[10px] opacity-75">
                                ({rec.totalVisits} {rec.totalVisits === 1 ? 'orden' : 'órdenes'})
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryModalPlate(rec.normPlate)}
                              className={`px-2 py-1 text-[10px] font-bold border-l cursor-pointer inline-flex items-center gap-1 ${
                                isSelected
                                  ? 'border-slate-700 text-amber-300 hover:bg-slate-800'
                                  : 'border-amber-200 text-indigo-700 hover:bg-indigo-50'
                              }`}
                              title="Ver historial completo de esta motocicleta"
                            >
                              <History className="w-3 h-3" />
                              <span>Historial</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Plate match alert if plate already exists in registry */}
                {plateMatchRecord && (
                  <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="text-indigo-950">
                      <span className="font-bold">Placa {plateMatchRecord.plate} ya registrada</span>
                      {' · '}
                      <span>
                        {[plateMatchRecord.brand, plateMatchRecord.model].filter(Boolean).join(' ') || 'Moto'}
                      </span>
                      {' · Cliente: '}
                      <strong>{plateMatchRecord.customerName}</strong>
                      {' · '}
                      <span className="font-semibold text-indigo-700">
                        {plateMatchRecord.totalVisits}{' '}
                        {plateMatchRecord.totalVisits === 1 ? 'trabajo previo' : 'trabajos previos'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApplyMotorcycleToOrderForm(plateMatchRecord)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Cargar ficha
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryModalPlate(plateMatchRecord.normPlate)}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        <span>Ver historial</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Placa (Venezuela) *</label>
                    <input
                      type="text"
                      required
                      value={orderForm.plate}
                      onChange={(e) => setOrderForm({ ...orderForm, plate: e.target.value.toUpperCase() })}
                      placeholder="Ej. AE8C90G"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Marca *</label>
                    <input
                      type="text"
                      required
                      value={orderForm.brand}
                      onChange={(e) => setOrderForm({ ...orderForm, brand: e.target.value })}
                      placeholder="Ej. Bera, Empire, Yamaha"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Modelo *</label>
                    <input
                      type="text"
                      required
                      value={orderForm.model}
                      onChange={(e) => setOrderForm({ ...orderForm, model: e.target.value })}
                      placeholder="Ej. SBR 150, Horse, Outlook"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Año</label>
                    <input
                      type="number"
                      value={orderForm.year}
                      onChange={(e) => setOrderForm({ ...orderForm, year: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Color de la Moto</label>
                    <input
                      type="text"
                      value={orderForm.color}
                      onChange={(e) => setOrderForm({ ...orderForm, color: e.target.value })}
                      placeholder="Ej. Azul Eléctrico"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kilometraje Actual</label>
                    <input
                      type="number"
                      value={orderForm.mileage}
                      onChange={(e) => setOrderForm({ ...orderForm, mileage: Number(e.target.value) })}
                      placeholder="Ej. 12500"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nivel de Gasolina</label>
                    <select
                      value={orderForm.fuelLevel}
                      onChange={(e) => setOrderForm({ ...orderForm, fuelLevel: e.target.value as FuelLevel })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-medium"
                    >
                      {FUEL_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Serial de Chasis (opcional)
                    </label>
                    <input
                      type="text"
                      value={orderForm.serialChassis}
                      onChange={(e) =>
                        setOrderForm({ ...orderForm, serialChassis: e.target.value.toUpperCase() })
                      }
                      placeholder="Ej. 8Z7PCK..."
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Serial de Motor (opcional)
                    </label>
                    <input
                      type="text"
                      value={orderForm.serialEngine}
                      onChange={(e) =>
                        setOrderForm({ ...orderForm, serialEngine: e.target.value.toUpperCase() })
                      }
                      placeholder="Ej. 162FMJ..."
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Garantía de trabajo anterior */}
                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    orderForm.isWarranty
                      ? 'bg-indigo-50/80 border-indigo-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <ShieldCheck
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          orderForm.isWarranty ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <p className="font-bold text-slate-900 text-xs">
                          ¿Esta moto ingresa por garantía de un trabajo anterior?
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Marca si corresponde a revisión o corrección cubierta por garantía del taller.
                        </p>
                      </div>
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderForm((prev) => ({
                            ...prev,
                            isWarranty: false,
                            warrantyOriginalOrderNumber: '',
                            warrantyNotes: '',
                          }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          !orderForm.isWarranty
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        No (Normal)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOrderForm((prev) => ({
                            ...prev,
                            isWarranty: true,
                          }))
                        }
                        className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          orderForm.isWarranty
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:text-indigo-700'
                        }`}
                      >
                        Sí, es Garantía
                      </button>
                    </div>
                  </div>

                  {orderForm.isWarranty && (
                    <div className="mt-3 pt-3 border-t border-indigo-200 space-y-2.5">
                      {previousOrdersForNewWarranty.length > 0 && (
                        <div>
                          <label className="block font-semibold text-indigo-900 text-[11px] mb-1">
                            Seleccionar orden anterior de esta moto / cliente (opcional)
                          </label>
                          <select
                            value={
                              previousOrdersForNewWarranty.some(
                                (o) => o.orderNumber === orderForm.warrantyOriginalOrderNumber
                              )
                                ? orderForm.warrantyOriginalOrderNumber
                                : ''
                            }
                            onChange={(e) => {
                              const selectedNum = e.target.value;
                              const matched = previousOrdersForNewWarranty.find(
                                (o) => o.orderNumber === selectedNum
                              );
                              setOrderForm((prev) => ({
                                ...prev,
                                warrantyOriginalOrderNumber: selectedNum,
                                warrantyNotes:
                                  !prev.warrantyNotes.trim() && matched
                                    ? `Trabajo anterior: ${matched.serviceType} - ${matched.reportedIssue}`
                                    : prev.warrantyNotes,
                              }));
                            }}
                            className="w-full p-2 rounded-lg border border-indigo-200 bg-white text-xs text-slate-800"
                          >
                            <option value="">-- Elegir orden anterior registrada --</option>
                            {previousOrdersForNewWarranty.map((prevOrd) => (
                              <option key={prevOrd.id} value={prevOrd.orderNumber}>
                                {prevOrd.orderNumber} ·{' '}
                                {new Date(prevOrd.createdAt).toLocaleDateString('es-VE')} ·{' '}
                                {prevOrd.serviceType} ({prevOrd.motorcycle.plate})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-indigo-900 text-[11px] mb-1">
                            N° Orden Anterior (opcional)
                          </label>
                          <input
                            type="text"
                            value={orderForm.warrantyOriginalOrderNumber}
                            onChange={(e) =>
                              setOrderForm({
                                ...orderForm,
                                warrantyOriginalOrderNumber: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Ej. ORD-2026-0045"
                            className="w-full p-2 rounded-lg border border-indigo-200 bg-white font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-indigo-900 text-[11px] mb-1">
                            Detalle del Trabajo Anterior / Garantía (opcional)
                          </label>
                          <input
                            type="text"
                            value={orderForm.warrantyNotes}
                            onChange={(e) =>
                              setOrderForm({ ...orderForm, warrantyNotes: e.target.value })
                            }
                            placeholder="Ej. Ajuste de carburación realizado la semana pasada"
                            className="w-full p-2 rounded-lg border border-indigo-200 bg-white text-xs"
                          />
                        </div>
                      </div>

                      {orderForm.laborCostUSD > 0 && orderForm.servicesList.length === 0 && (
                        <div className="flex items-center justify-between gap-2 bg-white/80 px-2.5 py-1.5 rounded-lg border border-indigo-200 text-[11px]">
                          <span className="text-indigo-900">
                            ¿La garantía no tiene costo de mano de obra?
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setOrderForm((prev) => ({ ...prev, laborCostUSD: 0 }))
                            }
                            className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer transition-colors"
                          >
                            Poner Mano de Obra en $0
                          </button>
                        </div>
                      )}
                      <p className="text-[11px] text-indigo-800 bg-white/70 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                        Por ser garantía, esta orden no se agregará a Cuentas por Cobrar.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Service Details */}
              <div className="space-y-3 pb-3 border-b border-slate-200">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-600" />
                  <span>Tipo de Servicio y Diagnóstico</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tipo de Trabajo *</label>
                    <select
                      value={orderForm.serviceType}
                      onChange={(e) => setOrderForm({ ...orderForm, serviceType: e.target.value as WorkshopServiceType })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-amber-700"
                    >
                      {(isLockedMechanic ? mechanicServiceTypes : serviceTypes).map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <ServiceTechnicianSelector
                      technicians={technicians}
                      selectedId={orderForm.assignedTechnicianId}
                      selectedName={orderForm.assignedTechnician}
                      selectedPhone={orderForm.assignedTechnicianPhone}
                      onChange={(next) => {
                        setOrderForm((prev) => ({
                          ...prev,
                          assignedTechnicianId: next.id,
                          assignedTechnician: next.name,
                          assignedTechnicianPhone: next.phone,
                        }));
                        setNewServiceTech(next.name);
                        setNewServiceTechId(next.id);
                      }}
                      onOpenCreateTech={(prefill) =>
                        handleOpenCreateTechModal({ kind: 'create-order' }, prefill)
                      }
                      onOpenEditTech={(tech) => handleOpenEditTechModal(tech, 'create')}
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Motivo de Ingreso / Solicitud del Cliente *</label>
                  <textarea
                    rows={2}
                    required
                    value={orderForm.reportedIssue}
                    onChange={(e) => setOrderForm({ ...orderForm, reportedIssue: e.target.value })}
                    placeholder="Ej. Falla en freno delantero y retapizado de asiento con cuero náutico..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Diagnóstico Inicial del Taller</label>
                  <textarea
                    rows={2}
                    value={orderForm.diagnosis}
                    onChange={(e) => setOrderForm({ ...orderForm, diagnosis: e.target.value })}
                    placeholder="Observaciones de ingreso, rayones previos, diagnóstico mecánico..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>

                {/* Fotos del Antes y Después para Moto (Opcionales: Subir desde PC o Link Google Drive) */}
                <div className="pt-1 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-purple-600" />
                    <span className="font-bold text-slate-800 text-xs">
                      Fotos del Antes y Después (Opcional · Subir desde PC o Link de Drive)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <SeatPhotoUploader
                      label="Foto del Antes (Recibido)"
                      helperText="Sube desde tu PC o pega un enlace de Google Drive."
                      required={false}
                      accent="purple"
                      value={orderForm.seatIntakePhoto}
                      onChange={(url) =>
                        setOrderForm((prev) => ({ ...prev, seatIntakePhoto: url }))
                      }
                      onPreview={(src, title) => setLightboxPhoto({ src, title })}
                    />
                    <SeatPhotoUploader
                      label="Foto del Después (Entregado)"
                      helperText="Puedes subirla o pegar el link de Drive ahora o al entregar."
                      required={false}
                      accent="emerald"
                      value={orderForm.seatDeliveryPhoto}
                      onChange={(url) =>
                        setOrderForm((prev) => ({ ...prev, seatDeliveryPhoto: url }))
                      }
                      onPreview={(src, title) => setLightboxPhoto({ src, title })}
                    />
                  </div>
                </div>
              </div>
                </>
              )}

              {/* Spare parts: Search Warehouse OR Create New Part (shared for Motocicleta & Asiento) */}
              <div className="space-y-3 pb-3 border-b border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-amber-600" />
                    <span>Repuestos e Insumos ({orderForm.selectedParts.length})</span>
                  </h4>
                  <span className="text-[11px] font-mono font-bold text-slate-700">
                    Subtotal Repuestos: {formatUSD(orderForm.selectedParts.reduce((s, p) => s + p.total, 0))}
                  </span>
                </div>

                <ServicePartsPicker
                  products={products}
                  selectedParts={orderForm.selectedParts}
                  bcvRate={rate}
                  onAddInventoryPart={handleAddInventoryPartToNewOrder}
                  onAddCustomPart={handleAddCustomPartToNewOrder}
                  validateStock={true}
                />

                <SelectedPartsTable
                  parts={orderForm.selectedParts}
                  products={products}
                  bcvRate={rate}
                  onUpdateQty={handleUpdatePartQtyInNewOrder}
                  onUpdatePrice={handleUpdatePartPriceInNewOrder}
                  onUpdatePhoto={handleUpdatePartPhotoInNewOrder}
                  onRemove={handleRemovePartFromOrder}
                />
              </div>

              {/* Services & Labor in USD (with per-service searchable technician picker) */}
              <div className="space-y-3 pb-3 border-b border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-amber-600" />
                    <span>Servicios y Reparaciones ({orderForm.servicesList.length})</span>
                  </h4>
                  <span className="text-[11px] font-mono font-bold text-emerald-700">
                    Mano de Obra:{' '}
                    {formatUSD(
                      orderForm.servicesList.length > 0
                        ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                        : Number(orderForm.laborCostUSD)
                    )}
                  </span>
                </div>

                {/* Quick Presets (Saved custom + built-in presets for Seat / Workshop) */}
                {(() => {
                  const { customPresets, builtInPresets } = getPresetsForEntryType(orderForm.entryType);
                  const isSeat = orderForm.entryType === 'ASIENTO';
                  return (
                    <div className="space-y-2">
                      {customPresets.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-bold text-purple-600 block">
                            Mis Servicios Preguardados (1 Clic para Agregar):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {customPresets.map((preset) => (
                              <div
                                key={preset.id}
                                className="inline-flex items-center bg-purple-50 border border-purple-200 rounded-lg overflow-hidden text-[11px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleAddServiceToNewOrder(preset.name, preset.cost)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-purple-900 hover:bg-purple-100 transition-colors cursor-pointer font-medium"
                                >
                                  <Plus className="w-3 h-3 text-purple-600" />
                                  <span>{preset.name}</span>
                                  <strong className="text-purple-700 font-mono">(${preset.cost})</strong>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWorkshopServicePreset(preset.id)}
                                  className="px-1.5 py-1 text-purple-400 hover:text-rose-600 hover:bg-rose-50 border-l border-purple-200 transition-colors cursor-pointer"
                                  title="Eliminar de servicios preguardados"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {isSeat
                            ? 'Servicios Preguardados de Asientos / Tapicería (1 Clic para Agregar):'
                            : 'Servicios Frecuentes de Taller (1 Clic para Agregar):'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {builtInPresets.map((preset, prIdx) => (
                            <button
                              key={prIdx}
                              type="button"
                              onClick={() => handleAddServiceToNewOrder(preset.name, preset.cost)}
                              className={`inline-flex items-center gap-1 px-2 py-1 bg-white border rounded-lg text-[11px] transition-colors cursor-pointer font-medium ${
                                isSeat
                                  ? 'hover:bg-purple-50 text-slate-700 hover:text-purple-900 border-slate-200 hover:border-purple-300'
                                  : 'hover:bg-amber-50 text-slate-700 hover:text-amber-900 border-slate-200 hover:border-amber-300'
                              }`}
                            >
                              <Plus className={`w-3 h-3 ${isSeat ? 'text-purple-500' : 'text-amber-500'}`} />
                              <span>{preset.name}</span>
                              <strong className={`font-mono ${isSeat ? 'text-purple-700' : 'text-amber-700'}`}>
                                (${preset.cost})
                              </strong>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Custom Service Adder with Searchable Technician Picker */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <span className="font-semibold text-slate-700 text-[11px] block">
                    Crear y Agregar Nuevo Servicio con Técnico Asignado:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={newServiceName}
                        onChange={(e) => setNewServiceName(e.target.value)}
                        placeholder={
                          orderForm.entryType === 'ASIENTO'
                            ? 'Ej. Tapizado con costura doble, espuma gel...'
                            : 'Descripción del trabajo...'
                        }
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2 py-1.5">
                        <span className="text-slate-400 text-xs font-mono mr-1">$</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={newServiceCost}
                          onChange={(e) => setNewServiceCost(e.target.value)}
                          placeholder="0.00"
                          className="w-full font-mono font-bold text-xs focus:outline-hidden"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-4">
                      <TechnicianSearchPicker
                        technicians={technicians}
                        selectedId={newServiceTechId}
                        selectedName={newServiceTech}
                        placeholder="Buscar técnico para el servicio..."
                        emptyOptionLabel="Usar técnico principal de la orden"
                        size="sm"
                        onSelect={(next) => {
                          setNewServiceTech(next ? next.name : '');
                          setNewServiceTechId(next ? next.id : '');
                        }}
                        onOpenCreateTech={(prefill) =>
                          handleOpenCreateTechModal({ kind: 'create-service-adder' }, prefill)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => handleAddServiceToNewOrder()}
                        className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5 text-amber-400" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-sky-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newServiceIsExternal}
                        onChange={(e) => setNewServiceIsExternal(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-sky-600 cursor-pointer"
                      />
                      <span>Servicio externo (fuera de nuestra empresa)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newServiceSavePreset}
                        onChange={(e) => setNewServiceSavePreset(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-purple-600 cursor-pointer"
                      />
                      <span>Guardar también en servicios preguardados para futuras órdenes</span>
                    </label>
                  </div>

                  {newServiceIsExternal && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg bg-sky-50 border border-sky-200">
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          Taller / Proveedor externo
                        </label>
                        <input
                          type="text"
                          value={newServiceExternalProvider}
                          onChange={(e) => setNewServiceExternalProvider(e.target.value)}
                          placeholder="Ej. Tornería López, Latonería El Sol..."
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs text-slate-800"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          ¿Quién recibió el pago?
                        </label>
                        <select
                          value={newServicePaymentReceiverType}
                          onChange={(e) =>
                            setNewServicePaymentReceiverType(
                              e.target.value as ExternalServicePaymentReceiverType
                            )
                          }
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs font-medium text-slate-800"
                        >
                          {(
                            Object.keys(
                              EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS
                            ) as ExternalServicePaymentReceiverType[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          Nombre de quien recibió el pago
                        </label>
                        <input
                          type="text"
                          value={newServicePaymentReceiverName}
                          onChange={(e) => setNewServicePaymentReceiverName(e.target.value)}
                          placeholder={
                            newServicePaymentReceiverType === 'EMPRESA'
                              ? 'Ej. Caja principal / Punto de venta'
                              : newServicePaymentReceiverType === 'PROVEEDOR_EXTERNO'
                                ? 'Ej. Igual al proveedor o encargado'
                                : newServicePaymentReceiverType === 'TECNICO'
                                  ? 'Ej. Nombre del técnico'
                                  : 'Ej. Nombre de la persona'
                          }
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs text-slate-800"
                        />
                      </div>
                      <p className="sm:col-span-12 text-[10px] text-sky-700">
                        Los servicios externos se suman al total de la orden, pero no generan comisión para los técnicos internos.
                      </p>
                    </div>
                  )}
                </div>

                {orderForm.servicesList.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase font-bold tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Servicio</th>
                          <th className="py-2 px-3 w-56">Técnico Asignado (Buscador)</th>
                          <th className="py-2 px-3 w-28 text-right">Costo ($)</th>
                          <th className="py-2 px-3 w-10 text-center">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {orderForm.servicesList.map((srv, sIdx) => (
                          <tr
                            key={srv.id || sIdx}
                            className={srv.isExternal ? 'bg-sky-50/40 hover:bg-sky-50/70' : 'hover:bg-slate-50'}
                          >
                            <td className="py-2 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900">{srv.name}</span>
                                {srv.isExternal && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 text-[9px] font-bold uppercase tracking-wide">
                                    Externo
                                  </span>
                                )}
                              </div>
                              <label className="inline-flex items-center gap-1.5 mt-1 text-[10px] text-slate-500 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={Boolean(srv.isExternal)}
                                  onChange={(e) =>
                                    handleUpdateServiceExternalInNewOrder(sIdx, {
                                      isExternal: e.target.checked,
                                      externalPaymentReceiverType: e.target.checked
                                        ? srv.externalPaymentReceiverType || 'PROVEEDOR_EXTERNO'
                                        : undefined,
                                    })
                                  }
                                  className="w-3 h-3 rounded accent-sky-600 cursor-pointer"
                                />
                                <span>Servicio externo</span>
                              </label>
                            </td>
                            <td className="py-2 px-3">
                              {srv.isExternal ? (
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    value={srv.externalProvider || ''}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInNewOrder(sIdx, {
                                        externalProvider: e.target.value,
                                      })
                                    }
                                    placeholder="Proveedor externo..."
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[11px]"
                                  />
                                  <select
                                    value={srv.externalPaymentReceiverType || 'PROVEEDOR_EXTERNO'}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInNewOrder(sIdx, {
                                        externalPaymentReceiverType: e.target
                                          .value as ExternalServicePaymentReceiverType,
                                      })
                                    }
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[10px] font-medium text-sky-900"
                                  >
                                    {(
                                      Object.keys(
                                        EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS
                                      ) as ExternalServicePaymentReceiverType[]
                                    ).map((key) => (
                                      <option key={key} value={key}>
                                        Recibió: {EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS[key]}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={srv.externalPaymentReceiverName || ''}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInNewOrder(sIdx, {
                                        externalPaymentReceiverName: e.target.value,
                                      })
                                    }
                                    placeholder="Nombre quien recibió el pago..."
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[10px]"
                                  />
                                </div>
                              ) : (
                                <TechnicianSearchPicker
                                  technicians={technicians}
                                  selectedId={srv.technicianId}
                                  selectedName={srv.technician}
                                  placeholder="Buscar técnico..."
                                  emptyOptionLabel="Sin técnico específico"
                                  size="sm"
                                  onSelect={(next) =>
                                    handleUpdateServiceTechnicianInNewOrder(sIdx, next)
                                  }
                                  onOpenCreateTech={(prefill) =>
                                    handleOpenCreateTechModal(
                                      { kind: 'create-service-row', index: sIdx },
                                      prefill
                                    )
                                  }
                                />
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="inline-flex items-center gap-0.5 justify-end">
                                <span className="text-slate-400 font-mono text-[10px]">$</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={srv.cost}
                                  onChange={(e) =>
                                    handleUpdateServiceCostInNewOrder(
                                      sIdx,
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="w-16 p-1 text-right font-mono font-bold text-xs border border-slate-200 rounded bg-white"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveServiceFromNewOrder(sIdx)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Eliminar servicio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {orderForm.servicesList.length > 0
                        ? 'Total Mano de Obra ($ USD) (Calculado por servicios)'
                        : orderForm.entryType === 'ASIENTO'
                        ? 'Mano de Obra ($ USD) (Opcional si no agregas servicios)'
                        : 'Mano de Obra ($ USD) *'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required={orderForm.entryType !== 'ASIENTO'}
                      readOnly={orderForm.servicesList.length > 0}
                      value={
                        orderForm.servicesList.length > 0
                          ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : orderForm.laborCostUSD
                      }
                      onChange={(e) =>
                        setOrderForm({ ...orderForm, laborCostUSD: Number(e.target.value) })
                      }
                      className={`w-full p-2.5 rounded-lg border border-slate-200 font-mono font-bold ${
                        orderForm.servicesList.length > 0
                          ? 'bg-emerald-50 text-emerald-950'
                          : 'bg-slate-50'
                      }`}
                    />
                    <span className="text-[10px] text-emerald-700 font-mono">
                      = {formatBs(
                        (orderForm.servicesList.length > 0
                          ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : Number(orderForm.laborCostUSD)) * rate
                      )} a tasa BCV
                    </span>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Fecha / Hora Estimada de Entrega</label>
                    <input
                      type="text"
                      value={orderForm.estimatedDelivery}
                      onChange={(e) => setOrderForm({ ...orderForm, estimatedDelivery: e.target.value })}
                      placeholder="Ej. Hoy 5:00 PM, Mañana 11 AM"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Corte y Costura del Forro (cuando es Tapicería de Asientos o incluye un forro en repuestos) */}
              {(orderForm.entryType === 'ASIENTO' ||
                orderForm.selectedParts.some((p) => isSeatCoverSaleItem(p))) && (() => {
                const coverParts = orderForm.selectedParts.filter((p) => isSeatCoverSaleItem(p));
                const coverPrice =
                  coverParts.length > 0
                    ? coverParts.reduce((s, p) => s + p.total, 0)
                    : orderForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                      (orderForm.servicesList.length > 0
                        ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                        : Number(orderForm.laborCostUSD) || 0);
                const suggestedMatCost = coverParts.reduce((sum, part) => {
                  const prod = products.find((pr) => pr.id === part.productId);
                  return sum + (Number(prod?.costPrice) || 0) * part.quantity;
                }, 0);
                return (
                  <div className="pb-3 border-b border-slate-200">
                    <SeatCoverLaborSection
                      value={orderForm.coverLabor}
                      onChange={(next) =>
                        setOrderForm((prev) => ({ ...prev, coverLabor: next }))
                      }
                      technicians={technicians}
                      bcvRate={rate}
                      coverSalePriceUSD={coverPrice}
                      suggestedMaterialCostUSD={suggestedMatCost}
                    />
                  </div>
                );
              })()}

              {/* Initial Payment Status (Pendiente / Dejó Abono / Pagado Total) — Shared for Motocicleta & Asiento */}
              {(() => {
                const draftTotalUSD =
                  orderForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                  (orderForm.servicesList.length > 0
                    ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                    : Number(orderForm.laborCostUSD) || 0);
                const draftTotalBs = Math.round(draftTotalUSD * rate * 100) / 100;
                const rawAbonoInput = parseFloat(orderForm.initialPaymentAmount) || 0;
                const abonoUSDPreview =
                  orderForm.initialPaymentCurrency === 'BS'
                    ? Math.round((rawAbonoInput / (rate || 1)) * 100) / 100
                    : Math.round(rawAbonoInput * 100) / 100;
                const abonoBsPreview =
                  orderForm.initialPaymentCurrency === 'BS'
                    ? Math.round(rawAbonoInput * 100) / 100
                    : Math.round(rawAbonoInput * rate * 100) / 100;
                const remainingPreviewUSD = Math.max(0, Math.round((draftTotalUSD - abonoUSDPreview) * 100) / 100);

                return (
                  <div className="space-y-3 pb-3 border-b border-slate-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Estado de Pago Inicial (Abono o Pago Total)</span>
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        Aplica para Taller de Mecánica y Tapicería
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderForm((prev) => ({ ...prev, initialPaymentMode: 'PENDIENTE' }))
                        }
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          orderForm.initialPaymentMode === 'PENDIENTE'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pendiente</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOrderForm((prev) => ({ ...prev, initialPaymentMode: 'ABONO' }))
                        }
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          orderForm.initialPaymentMode === 'ABONO'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Dejó Abono</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOrderForm((prev) => ({ ...prev, initialPaymentMode: 'PAGADO' }))
                        }
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          orderForm.initialPaymentMode === 'PAGADO'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Pagado Total</span>
                      </button>
                    </div>

                    {orderForm.initialPaymentMode !== 'PENDIENTE' && (
                      <div
                        className={`p-3.5 rounded-xl border space-y-3 ${
                          orderForm.initialPaymentMode === 'PAGADO'
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-blue-50/70 border-blue-200'
                        }`}
                      >
                        {orderForm.initialPaymentMode === 'ABONO' ? (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-800 text-xs">
                                Moneda del Abono Inicial:
                              </span>
                              <div className="inline-flex bg-white border border-blue-200 rounded-lg p-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentCurrency: 'USD',
                                      initialPaymentMethod: isBsPaymentMethod(prev.initialPaymentMethod)
                                        ? 'Dólares Efectivo (USD)'
                                        : prev.initialPaymentMethod,
                                    }))
                                  }
                                  className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                                    orderForm.initialPaymentCurrency === 'USD'
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  Divisas ($ USD)
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentCurrency: 'BS',
                                      initialPaymentMethod: !isBsPaymentMethod(prev.initialPaymentMethod)
                                        ? 'Pago Móvil'
                                        : prev.initialPaymentMethod,
                                    }))
                                  }
                                  className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                                    orderForm.initialPaymentCurrency === 'BS'
                                      ? 'bg-blue-600 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  Bolívares (Bs)
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  {orderForm.initialPaymentCurrency === 'BS'
                                    ? 'Monto Abonado (Bs.) *'
                                    : 'Monto Abonado ($ USD) *'}
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={orderForm.initialPaymentAmount}
                                  onChange={(e) =>
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentAmount: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    orderForm.initialPaymentCurrency === 'BS' ? 'Ej. 1500.00' : 'Ej. 10.00'
                                  }
                                  className="w-full p-2.5 rounded-lg border border-blue-300 bg-white font-mono font-bold text-sm"
                                />
                                {rawAbonoInput > 0 && (
                                  <span className="text-[11px] font-mono text-blue-800 font-semibold block mt-1">
                                    {orderForm.initialPaymentCurrency === 'BS'
                                      ? `Equiv. BCV: ${formatUSD(abonoUSDPreview)} · Resta: ${formatUSD(remainingPreviewUSD)}`
                                      : `Equiv. BCV: ${formatBs(abonoBsPreview)} · Resta: ${formatUSD(remainingPreviewUSD)}`}
                                  </span>
                                )}
                              </div>

                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Método de Pago *
                                </label>
                                <select
                                  value={orderForm.initialPaymentMethod}
                                  onChange={(e) => {
                                    const nextMethod = e.target.value as PaymentMethod;
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentMethod: nextMethod,
                                      initialPaymentCurrency: isBsPaymentMethod(nextMethod) ? 'BS' : 'USD',
                                    }));
                                  }}
                                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-xs"
                                >
                                  {SERVICE_PAYMENT_METHODS.map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
                              <span className="font-bold text-emerald-800 text-xs">
                                Se registrará como PAGADO EN SU TOTALIDAD:
                              </span>
                              <span className="font-mono font-bold text-emerald-900 text-xs">
                                {formatUSD(draftTotalUSD)} ({formatBs(draftTotalBs)})
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Método de Pago *
                                </label>
                                <select
                                  value={orderForm.initialPaymentMethod}
                                  onChange={(e) => {
                                    const nextMethod = e.target.value as PaymentMethod;
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentMethod: nextMethod,
                                      initialPaymentCurrency: isBsPaymentMethod(nextMethod) ? 'BS' : 'USD',
                                    }));
                                  }}
                                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-xs"
                                >
                                  {SERVICE_PAYMENT_METHODS.map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Referencia / Comprobante (Opcional)
                                </label>
                                <input
                                  type="text"
                                  value={orderForm.initialPaymentReference}
                                  onChange={(e) =>
                                    setOrderForm((prev) => ({
                                      ...prev,
                                      initialPaymentReference: e.target.value,
                                    }))
                                  }
                                  placeholder="Ej. Ref. 049218"
                                  className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {orderForm.initialPaymentMethod === 'Pago Móvil' && (
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Cuenta Destino Pago Móvil
                              </label>
                              <select
                                value={orderForm.initialPaymentPagoMovilAccount}
                                onChange={(e) =>
                                  setOrderForm((prev) => ({
                                    ...prev,
                                    initialPaymentPagoMovilAccount: e.target
                                      .value as PagoMovilAccountOption,
                                  }))
                                }
                                className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                              >
                                <option value="BANESCO_PERSONAL">Banesco Personal</option>
                                <option value="PROVINCIAL">Provincial</option>
                                <option value="BANESCO_SMCC">SMCC Banesco (4333)</option>
                              </select>
                            </div>
                          )}

                          {orderForm.initialPaymentMode === 'ABONO' && (
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Referencia / Nota (Opcional)
                              </label>
                              <input
                                type="text"
                                value={orderForm.initialPaymentReference}
                                onChange={(e) =>
                                  setOrderForm((prev) => ({
                                    ...prev,
                                    initialPaymentReference: e.target.value,
                                  }))
                                }
                                placeholder="Ej. Ref. 049218 o nota del abono"
                                className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                              />
                            </div>
                          )}
                        </div>

                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={orderForm.initialPaymentSyncTreasury}
                            onChange={(e) =>
                              setOrderForm((prev) => ({
                                ...prev,
                                initialPaymentSyncTreasury: e.target.checked,
                              }))
                            }
                            className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                          />
                          <span>Registrar automáticamente este ingreso en Tesorería</span>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Notify technician toggle */}
              {orderForm.assignedTechnician.trim() && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={orderForm.notifyTechnicianOnCreate}
                    onChange={(e) =>
                      setOrderForm({ ...orderForm, notifyTechnicianOnCreate: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 block">
                      Preparar notificación WhatsApp para el técnico ({orderForm.assignedTechnician})
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Al guardar la orden, se abrirán listas las notificaciones tanto para el cliente como para el técnico asignado.
                    </span>
                  </div>
                </label>
              )}

              {/* Modal footer with dual total */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Total de la Orden</span>
                  <span className="text-lg font-bold font-mono text-slate-950 block">
                    {formatUSD(
                      orderForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                        (orderForm.servicesList.length > 0
                          ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : Number(orderForm.laborCostUSD) || 0)
                    )}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 font-mono">
                    {formatBs(
                      (orderForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                        (orderForm.servicesList.length > 0
                          ? orderForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : Number(orderForm.laborCostUSD) || 0)) *
                        rate
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsNewOrderModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className={`px-5 py-2 font-bold text-xs rounded-lg shadow-sm cursor-pointer ${
                      orderForm.entryType === 'ASIENTO'
                        ? 'bg-purple-700 hover:bg-purple-800 text-white'
                        : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    }`}
                  >
                    {orderForm.entryType === 'ASIENTO'
                      ? 'Crear Orden de Asiento'
                      : 'Guardar Orden y Notificar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Orden de Servicio y Reparación */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh] my-auto animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className={`p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${editForm.entryType === 'ASIENTO' ? 'bg-purple-900' : 'bg-slate-900'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${editForm.entryType === 'ASIENTO' ? 'bg-purple-500/20 border-purple-400/40 text-purple-200' : 'bg-amber-500/20 border-amber-500/30 text-amber-400'}`}>
                  {editForm.entryType === 'ASIENTO' ? <Scissors className="w-5 h-5" /> : <Edit3 className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base font-display">
                      Editar Orden #{editForm.orderNumber}
                    </h3>
                    {editForm.entryType === 'ASIENTO' ? (
                      <span className="font-mono font-bold text-xs bg-purple-200 text-purple-950 px-2 py-0.5 rounded uppercase">
                        ASIENTO
                      </span>
                    ) : (
                      <span className="font-mono font-bold text-xs bg-amber-500 text-slate-950 px-2 py-0.5 rounded">
                        {editForm.plate || 'SIN PLACA'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Cliente: <strong>{editForm.customerName}</strong>
                    {editForm.customerPhone ? ` (${editForm.customerPhone})` : ''} ·{' '}
                    {editForm.entryType === 'ASIENTO'
                      ? `Asiento de ${editForm.model}`
                      : `${editForm.brand} ${editForm.model}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <div className="flex items-center gap-1.5 bg-slate-950/40 px-2.5 py-1.5 rounded-lg border border-white/15">
                  <span className="text-[11px] text-slate-300">Estado:</span>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as ServiceOrderStatus })}
                    className="bg-transparent text-xs font-bold text-amber-400 focus:outline-hidden cursor-pointer"
                  >
                    <option value="CREADA" className="bg-slate-900 text-amber-400">1. Creada / En Espera</option>
                    <option value="EN_PROCESO" className="bg-slate-900 text-blue-400">2. En Proceso</option>
                    <option value="CULMINADA" className="bg-slate-900 text-emerald-400">3. Culminada / Lista</option>
                    <option value="ENTREGADA" className="bg-slate-900 text-slate-300">4. Entregada</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                  title="Cerrar ventana"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 text-xs divide-y divide-slate-100">
              {editOrderError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-2 text-xs font-medium">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{editOrderError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditOrderError(null)}
                    className="p-0.5 hover:bg-rose-100 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Payment Status Banner inside Edit Modal */}
              {(() => {
                const liveOrder = serviceOrders.find((o) => o.id === editForm.id);
                if (!liveOrder) return null;
                const editLiveTotal =
                  editForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                  (editForm.servicesList.length > 0
                    ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                    : Number(editForm.laborCost || 0));
                const editPaySummary = getServiceOrderPaymentSummary(
                  { ...liveOrder, totalCost: editLiveTotal, totalCostBs: editLiveTotal * rate },
                  rate
                );
                return (
                  <div
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      editPaySummary.paymentStatus === 'PAGADO'
                        ? 'bg-emerald-50 border-emerald-200'
                        : editPaySummary.paymentStatus === 'ABONO'
                        ? 'bg-blue-50 border-blue-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-xs">
                          Estado de Pago de la Orden:
                        </span>
                        {editPaySummary.paymentStatus === 'PAGADO' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                            PAGADO TOTAL
                          </span>
                        ) : editPaySummary.paymentStatus === 'ABONO' ? (
                          <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]">
                            CON ABONO ({editPaySummary.paymentsCount})
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">
                            PENDIENTE DE PAGO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 font-mono">
                        Abonado: <strong>{formatUSD(editPaySummary.paidUSD)}</strong> ({formatBs(editPaySummary.paidBs)}) ·
                        Saldo Restante:{' '}
                        <strong className={editPaySummary.remainingUSD > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {formatUSD(editPaySummary.remainingUSD)} ({formatBs(editPaySummary.remainingBs)})
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPaymentModal(liveOrder, 'ABONO')}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer shrink-0"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Gestionar Abonos / Pago Total</span>
                    </button>
                  </div>
                );
              })()}

              {/* SECTION 0: Fotos del Antes y Después (Recibido y Entregado) */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                    <Camera className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">
                      {editForm.entryType === 'ASIENTO'
                        ? 'Fotos del Asiento — Antes y Después (Recibido y Entregado)'
                        : 'Fotos de la Orden de Taller — Antes y Después (Opcional)'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Sube la imagen desde tu computadora/cámara o pega directamente el link de Google Drive.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <SeatPhotoUploader
                    label={
                      editForm.entryType === 'ASIENTO'
                        ? 'Foto del Antes (Cómo se recibió el asiento) *'
                        : 'Foto del Antes (Cómo se recibió)'
                    }
                    helperText={
                      editForm.entryType === 'ASIENTO'
                        ? 'Obligatoria en órdenes de asiento. Sube foto o pega link de Drive.'
                        : 'Opcional. Sube desde tu PC o pega un enlace de Google Drive.'
                    }
                    required={editForm.entryType === 'ASIENTO'}
                    accent="purple"
                    value={editForm.seatIntakePhoto}
                    onChange={(url) => {
                      setEditOrderError(null);
                      setEditForm((prev) => ({ ...prev, seatIntakePhoto: url }));
                    }}
                    onPreview={(src, title) =>
                      setLightboxPhoto({
                        src,
                        title,
                        subtitle: `Orden #${editForm.orderNumber} · ${editForm.customerName}`,
                      })
                    }
                  />
                  <SeatPhotoUploader
                    label={
                      editForm.entryType === 'ASIENTO'
                        ? 'Foto del Después (Cómo se entregó el asiento)'
                        : 'Foto del Después (Trabajo terminado / entrega)'
                    }
                    helperText="Sube la foto terminada desde tu PC o pega el link de Google Drive."
                    required={false}
                    accent="emerald"
                    value={editForm.seatDeliveryPhoto}
                    onChange={(url) =>
                      setEditForm((prev) => ({ ...prev, seatDeliveryPhoto: url }))
                    }
                    onPreview={(src, title) =>
                      setLightboxPhoto({
                        src,
                        title,
                        subtitle: `Orden #${editForm.orderNumber} · ${editForm.customerName}`,
                      })
                    }
                  />
                </div>
              </div>

              {/* SECTION 1: Repuestos Utilizados */}
              <div className="space-y-4 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                      <Boxes className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Repuestos e Insumos ({editForm.selectedParts.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Agrega repuestos del almacén o piezas externas para la reparación.
                      </p>
                    </div>
                  </div>

                  <div className="bg-amber-50 border border-amber-200/80 px-3 py-1.5 rounded-lg text-right">
                    <span className="text-[10px] text-amber-800 uppercase font-bold block">Subtotal Repuestos</span>
                    <span className="font-mono font-bold text-amber-950 text-xs">
                      {formatUSD(editForm.selectedParts.reduce((s, p) => s + p.total, 0))}
                      <span className="text-[11px] font-normal text-amber-700 ml-1">
                        ({formatBs(editForm.selectedParts.reduce((s, p) => s + p.total, 0) * rate)})
                      </span>
                    </span>
                  </div>
                </div>

                {/* Sub-form to Add Part (Search Warehouse OR Manual Unsaved Part) */}
                <ServicePartsPicker
                  products={products}
                  selectedParts={editForm.selectedParts}
                  bcvRate={rate}
                  onAddInventoryPart={handleAddInventoryPartToEditOrder}
                  onAddCustomPart={handleAddCustomPartToEditOrder}
                  validateStock={false}
                />

                {/* Table of Parts in Order */}
                <SelectedPartsTable
                  parts={editForm.selectedParts}
                  products={products}
                  bcvRate={rate}
                  onUpdateQty={handleUpdatePartQtyInEdit}
                  onUpdatePrice={handleUpdatePartPriceInEdit}
                  onUpdatePhoto={handleUpdatePartPhotoInEdit}
                  onRemove={handleRemovePartFromEdit}
                />
              </div>

              {/* SECTION 2: Servicios y Reparaciones (Mano de Obra) */}
              <div className="space-y-4 pt-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Servicios y Reparaciones ({editForm.servicesList.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Agrega trabajos de mecánica, tapicería o mantenimiento a la orden.
                      </p>
                    </div>
                  </div>

                  <div className="bg-emerald-50 border border-emerald-200/80 px-3 py-1.5 rounded-lg text-right">
                    <span className="text-[10px] text-emerald-800 uppercase font-bold block">Total Mano de Obra</span>
                    <span className="font-mono font-bold text-emerald-950 text-xs">
                      {formatUSD(editForm.servicesList.length > 0 ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0) : editForm.laborCost)}
                      <span className="text-[11px] font-normal text-emerald-700 ml-1">
                        ({formatBs((editForm.servicesList.length > 0 ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0) : editForm.laborCost) * rate)})
                      </span>
                    </span>
                  </div>
                </div>

                {/* Quick Presets Strip (Custom pre-saved + built-in presets for Seat / Workshop) */}
                {(() => {
                  const { customPresets, builtInPresets } = getPresetsForEntryType(editForm.entryType);
                  const isSeat = editForm.entryType === 'ASIENTO';
                  return (
                    <div className="space-y-2.5">
                      {customPresets.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] uppercase font-bold text-purple-600 block">
                            Mis Servicios Preguardados (1 Clic para Agregar):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {customPresets.map((preset) => (
                              <div
                                key={preset.id}
                                className="inline-flex items-center bg-purple-50 border border-purple-200 rounded-lg overflow-hidden text-xs shadow-2xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleAddServiceToEdit(preset.name, preset.cost)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-purple-900 hover:bg-purple-100 transition-colors cursor-pointer font-medium"
                                >
                                  <Plus className="w-3 h-3 text-purple-600" />
                                  <span>{preset.name}</span>
                                  <strong className="text-purple-700 font-mono ml-0.5">(${preset.cost})</strong>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWorkshopServicePreset(preset.id)}
                                  className="px-1.5 py-1 text-purple-400 hover:text-rose-600 hover:bg-rose-50 border-l border-purple-200 transition-colors cursor-pointer"
                                  title="Eliminar de servicios preguardados"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          {isSeat
                            ? 'Servicios Preguardados de Asientos / Tapicería (1 Clic para Agregar):'
                            : 'Servicios Frecuentes de Taller (1 Clic para Agregar):'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {builtInPresets.map((preset, prIdx) => (
                            <button
                              key={prIdx}
                              type="button"
                              onClick={() => handleAddServiceToEdit(preset.name, preset.cost)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 bg-white border rounded-lg text-xs transition-colors cursor-pointer shadow-2xs font-medium ${
                                isSeat
                                  ? 'hover:bg-purple-50 text-slate-700 hover:text-purple-900 border-slate-200 hover:border-purple-300'
                                  : 'hover:bg-amber-50 text-slate-700 hover:text-amber-900 border-slate-200 hover:border-amber-300'
                              }`}
                            >
                              <Plus className={`w-3 h-3 ${isSeat ? 'text-purple-500' : 'text-amber-500'}`} />
                              <span>{preset.name}</span>
                              <strong className={`font-mono ml-0.5 ${isSeat ? 'text-purple-700' : 'text-amber-700'}`}>
                                (${preset.cost})
                              </strong>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Custom Service Adder Input */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <span className="font-semibold text-slate-700 text-xs block">
                    Crear y Agregar Nuevo Servicio / Mano de Obra con Técnico Asignado:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={editServiceName}
                        onChange={(e) => setEditServiceName(e.target.value)}
                        placeholder={
                          editForm.entryType === 'ASIENTO'
                            ? 'Ej. Retapizado especial, cambio de espuma, costura...'
                            : 'Descripción del trabajo (ej. Rectificación de disco, Pintura...)'
                        }
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2 py-1.5">
                        <span className="text-slate-400 text-xs font-mono mr-1">$</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editServiceCost}
                          onChange={(e) => setEditServiceCost(e.target.value)}
                          placeholder="0.00"
                          className="w-full font-mono font-bold text-xs focus:outline-hidden"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-4">
                      <TechnicianSearchPicker
                        technicians={technicians}
                        selectedId={editServiceTechId}
                        selectedName={editServiceTech}
                        placeholder="Buscar técnico registrado..."
                        emptyOptionLabel="Usar técnico principal de la orden"
                        size="sm"
                        onSelect={(next) => {
                          setEditServiceTech(next ? next.name : '');
                          setEditServiceTechId(next ? next.id : '');
                        }}
                        onOpenCreateTech={(prefill) =>
                          handleOpenCreateTechModal({ kind: 'edit-service-adder' }, prefill)
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => handleAddServiceToEdit()}
                        className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5 text-amber-400" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-sky-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editServiceIsExternal}
                        onChange={(e) => setEditServiceIsExternal(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-sky-600 cursor-pointer"
                      />
                      <span>Servicio externo (fuera de nuestra empresa)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editServiceSavePreset}
                        onChange={(e) => setEditServiceSavePreset(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-purple-600 cursor-pointer"
                      />
                      <span>Guardar también en servicios preguardados para futuras órdenes</span>
                    </label>
                  </div>

                  {editServiceIsExternal && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg bg-sky-50 border border-sky-200">
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          Taller / Proveedor externo
                        </label>
                        <input
                          type="text"
                          value={editServiceExternalProvider}
                          onChange={(e) => setEditServiceExternalProvider(e.target.value)}
                          placeholder="Ej. Tornería López, Latonería El Sol..."
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs text-slate-800"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          ¿Quién recibió el pago?
                        </label>
                        <select
                          value={editServicePaymentReceiverType}
                          onChange={(e) =>
                            setEditServicePaymentReceiverType(
                              e.target.value as ExternalServicePaymentReceiverType
                            )
                          }
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs font-medium text-slate-800"
                        >
                          {(
                            Object.keys(
                              EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS
                            ) as ExternalServicePaymentReceiverType[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS[key]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-bold uppercase text-sky-800 mb-1">
                          Nombre de quien recibió el pago
                        </label>
                        <input
                          type="text"
                          value={editServicePaymentReceiverName}
                          onChange={(e) => setEditServicePaymentReceiverName(e.target.value)}
                          placeholder={
                            editServicePaymentReceiverType === 'EMPRESA'
                              ? 'Ej. Caja principal / Punto de venta'
                              : editServicePaymentReceiverType === 'PROVEEDOR_EXTERNO'
                                ? 'Ej. Igual al proveedor o encargado'
                                : editServicePaymentReceiverType === 'TECNICO'
                                  ? 'Ej. Nombre del técnico'
                                  : 'Ej. Nombre de la persona'
                          }
                          className="w-full p-1.5 rounded-lg border border-sky-300 bg-white text-xs text-slate-800"
                        />
                      </div>
                      <p className="sm:col-span-12 text-[10px] text-sky-700">
                        Los servicios externos se suman al total de la orden, pero no generan comisión para los técnicos internos.
                      </p>
                    </div>
                  )}
                </div>

                {/* List of Services in Order */}
                {editForm.servicesList.length > 0 ? (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase font-bold tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Servicio / Reparación</th>
                          <th className="py-2.5 px-3 w-56">Técnico / Encargado (Buscador)</th>
                          <th className="py-2.5 px-3 w-32 text-right">Costo ($ / Bs)</th>
                          <th className="py-2.5 px-3 w-12 text-center">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {editForm.servicesList.map((srv, sIdx) => (
                          <tr
                            key={srv.id || sIdx}
                            className={
                              srv.isExternal
                                ? 'bg-sky-50/40 hover:bg-sky-50/70 transition-colors'
                                : 'hover:bg-slate-50 transition-colors'
                            }
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900">{srv.name}</span>
                                {srv.isExternal && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 text-[9px] font-bold uppercase tracking-wide">
                                    Externo
                                  </span>
                                )}
                              </div>
                              <label className="inline-flex items-center gap-1.5 mt-1 text-[10px] text-slate-500 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={Boolean(srv.isExternal)}
                                  onChange={(e) =>
                                    handleUpdateServiceExternalInEdit(sIdx, {
                                      isExternal: e.target.checked,
                                      externalPaymentReceiverType: e.target.checked
                                        ? srv.externalPaymentReceiverType || 'PROVEEDOR_EXTERNO'
                                        : undefined,
                                    })
                                  }
                                  className="w-3 h-3 rounded accent-sky-600 cursor-pointer"
                                />
                                <span>Servicio externo</span>
                              </label>
                            </td>
                            <td className="py-2.5 px-3">
                              {srv.isExternal ? (
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    value={srv.externalProvider || ''}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInEdit(sIdx, {
                                        externalProvider: e.target.value,
                                      })
                                    }
                                    placeholder="Proveedor externo..."
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[11px]"
                                  />
                                  <select
                                    value={srv.externalPaymentReceiverType || 'PROVEEDOR_EXTERNO'}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInEdit(sIdx, {
                                        externalPaymentReceiverType: e.target
                                          .value as ExternalServicePaymentReceiverType,
                                      })
                                    }
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[10px] font-medium text-sky-900"
                                  >
                                    {(
                                      Object.keys(
                                        EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS
                                      ) as ExternalServicePaymentReceiverType[]
                                    ).map((key) => (
                                      <option key={key} value={key}>
                                        Recibió: {EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS[key]}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={srv.externalPaymentReceiverName || ''}
                                    onChange={(e) =>
                                      handleUpdateServiceExternalInEdit(sIdx, {
                                        externalPaymentReceiverName: e.target.value,
                                      })
                                    }
                                    placeholder="Nombre quien recibió el pago..."
                                    className="w-full p-1 rounded border border-sky-200 bg-white text-[10px]"
                                  />
                                </div>
                              ) : (
                                <TechnicianSearchPicker
                                  technicians={technicians}
                                  selectedId={srv.technicianId}
                                  selectedName={srv.technician}
                                  placeholder={
                                    editForm.assignedTechnician
                                      ? `Orden: ${editForm.assignedTechnician}`
                                      : 'Buscar técnico registrado...'
                                  }
                                  emptyOptionLabel="Sin técnico específico"
                                  size="sm"
                                  onSelect={(next) =>
                                    handleUpdateServiceTechnicianInEdit(sIdx, next)
                                  }
                                  onOpenCreateTech={(prefill) =>
                                    handleOpenCreateTechModal(
                                      { kind: 'edit-service-row', index: sIdx },
                                      prefill
                                    )
                                  }
                                />
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-0.5 justify-end">
                                <span className="text-slate-400 font-mono text-[10px]">$</span>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={srv.cost}
                                  onChange={(e) => handleUpdateServiceCostInEdit(sIdx, parseFloat(e.target.value) || 0)}
                                  className="w-16 p-1 text-right font-mono font-bold text-xs border border-slate-200 rounded bg-white"
                                />
                              </div>
                              <span className="font-mono text-[10px] text-emerald-700 block">
                                {formatBs(srv.cost * rate)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveServiceFromEdit(sIdx)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer transition-colors"
                                title="Eliminar servicio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-slate-700 block">Mano de Obra Global:</span>
                      <span className="text-[11px] text-slate-400">Puedes agregar servicios detallados arriba o fijar un monto global.</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-mono font-bold text-slate-500">$</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={editForm.laborCost}
                        onChange={(e) => setEditForm({ ...editForm, laborCost: parseFloat(e.target.value) || 0 })}
                        className="w-20 p-1.5 text-right font-mono font-bold text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Corte y Costura del Forro (Edición de Tapicería de Asientos o con forro en repuestos) */}
              {(editForm.entryType === 'ASIENTO' ||
                editForm.selectedParts.some((p) => isSeatCoverSaleItem(p))) && (() => {
                const coverParts = editForm.selectedParts.filter((p) => isSeatCoverSaleItem(p));
                const coverPrice =
                  coverParts.length > 0
                    ? coverParts.reduce((s, p) => s + p.total, 0)
                    : editForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                      (editForm.servicesList.length > 0
                        ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                        : Number(editForm.laborCost) || 0);
                const suggestedMatCost = coverParts.reduce((sum, part) => {
                  const prod = products.find((pr) => pr.id === part.productId);
                  return sum + (Number(prod?.costPrice) || 0) * part.quantity;
                }, 0);
                return (
                  <div className="pt-5 pb-5 border-b border-slate-200">
                    <SeatCoverLaborSection
                      value={editForm.coverLabor}
                      onChange={(next) =>
                        setEditForm((prev) => ({ ...prev, coverLabor: next }))
                      }
                      technicians={technicians}
                      bcvRate={rate}
                      coverSalePriceUSD={coverPrice}
                      suggestedMaterialCostUSD={suggestedMatCost}
                    />
                  </div>
                );
              })()}

              {/* SECTION 3: Datos de la Moto y Cliente */}
              <div className="space-y-4 pt-5">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <User className="w-4 h-4 text-amber-600" />
                  <span>Ficha Técnica, Cliente y Diagnóstico de Taller</span>
                </h4>

                <ServiceCustomerSelector
                  customers={customers}
                  mode={editCustomerMode}
                  onModeChange={setEditCustomerMode}
                  defaultCity={settings.city}
                  phoneRequired={editForm.entryType !== 'ASIENTO'}
                  value={{
                    customerId: editForm.customerId,
                    customerName: editForm.customerName,
                    customerPhone: editForm.customerPhone,
                    customerDocument: editForm.customerDocument,
                    customerCity: editForm.customerCity,
                    customerAddress: editForm.customerAddress,
                  }}
                  onChange={(next) =>
                    setEditForm((prev) => ({
                      ...prev,
                      customerId: next.customerId,
                      customerName: next.customerName,
                      customerPhone: next.customerPhone,
                      customerDocument: next.customerDocument,
                      customerCity: next.customerCity,
                      customerAddress: next.customerAddress,
                    }))
                  }
                />

                {editForm.entryType === 'ASIENTO' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Modelo de la Moto *</label>
                    <input
                      type="text"
                      required
                      value={editForm.model}
                      onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                      placeholder="Ej. Bera SBR 150, Empire Horse..."
                      className="w-full p-2.5 rounded-lg border border-purple-200 bg-purple-50/30 focus:bg-white focus:outline-hidden focus:border-purple-500 text-xs font-semibold"
                    />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Placa *</label>
                        <input
                          type="text"
                          required
                          value={editForm.plate}
                          onChange={(e) => setEditForm({ ...editForm, plate: e.target.value.toUpperCase() })}
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono font-bold text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Marca</label>
                        <input
                          type="text"
                          value={editForm.brand}
                          onChange={(e) => setEditForm({ ...editForm, brand: e.target.value })}
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Modelo</label>
                        <input
                          type="text"
                          value={editForm.model}
                          onChange={(e) => setEditForm({ ...editForm, model: e.target.value })}
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Kilometraje</label>
                        <input
                          type="number"
                          value={editForm.mileage}
                          onChange={(e) => setEditForm({ ...editForm, mileage: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Color de la Moto</label>
                        <input
                          type="text"
                          value={editForm.color}
                          onChange={(e) => setEditForm({ ...editForm, color: e.target.value })}
                          placeholder="Ej. Azul Eléctrico"
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                          <Fuel className="w-3.5 h-3.5 text-amber-600" />
                          <span>Nivel de Gasolina</span>
                        </label>
                        <select
                          value={editForm.fuelLevel}
                          onChange={(e) => setEditForm({ ...editForm, fuelLevel: e.target.value as FuelLevel })}
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-medium text-xs"
                        >
                          {FUEL_LEVEL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Garantía de trabajo anterior (Edición) */}
                    <div
                      className={`rounded-xl border p-3 transition-colors ${
                        editForm.isWarranty
                          ? 'bg-indigo-50/80 border-indigo-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className={`w-4 h-4 shrink-0 ${
                              editForm.isWarranty ? 'text-indigo-600' : 'text-slate-400'
                            }`}
                          />
                          <span className="font-bold text-slate-900 text-xs">
                            ¿Garantía de un trabajo anterior?
                          </span>
                        </div>
                        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 self-start sm:self-center">
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                isWarranty: false,
                                warrantyOriginalOrderNumber: '',
                                warrantyNotes: '',
                              }))
                            }
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                              !editForm.isWarranty
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditForm((prev) => ({
                                ...prev,
                                isWarranty: true,
                              }))
                            }
                            className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                              editForm.isWarranty
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:text-indigo-700'
                            }`}
                          >
                            Sí, es Garantía
                          </button>
                        </div>
                      </div>

                      {editForm.isWarranty && (
                        <div className="mt-2.5 pt-2.5 border-t border-indigo-200 space-y-2">
                          {previousOrdersForEditWarranty.length > 0 && (
                            <select
                              value={
                                previousOrdersForEditWarranty.some(
                                  (o) => o.orderNumber === editForm.warrantyOriginalOrderNumber
                                )
                                  ? editForm.warrantyOriginalOrderNumber
                                  : ''
                              }
                              onChange={(e) => {
                                const selectedNum = e.target.value;
                                const matched = previousOrdersForEditWarranty.find(
                                  (o) => o.orderNumber === selectedNum
                                );
                                setEditForm((prev) => ({
                                  ...prev,
                                  warrantyOriginalOrderNumber: selectedNum,
                                  warrantyNotes:
                                    !prev.warrantyNotes.trim() && matched
                                      ? `Trabajo anterior: ${matched.serviceType} - ${matched.reportedIssue}`
                                      : prev.warrantyNotes,
                                }));
                              }}
                              className="w-full p-2 rounded-lg border border-indigo-200 bg-white text-xs text-slate-800"
                            >
                              <option value="">-- Vincular orden anterior registrada (opcional) --</option>
                              {previousOrdersForEditWarranty.map((prevOrd) => (
                                <option key={prevOrd.id} value={prevOrd.orderNumber}>
                                  {prevOrd.orderNumber} ·{' '}
                                  {new Date(prevOrd.createdAt).toLocaleDateString('es-VE')} ·{' '}
                                  {prevOrd.serviceType} ({prevOrd.motorcycle.plate})
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editForm.warrantyOriginalOrderNumber}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  warrantyOriginalOrderNumber: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="N° Orden anterior (ej. ORD-2026-0045)"
                              className="w-full p-2 rounded-lg border border-indigo-200 bg-white font-mono text-xs"
                            />
                            <input
                              type="text"
                              value={editForm.warrantyNotes}
                              onChange={(e) =>
                                setEditForm({ ...editForm, warrantyNotes: e.target.value })
                              }
                              placeholder="Detalle / motivo de la garantía (opcional)"
                              className="w-full p-2 rounded-lg border border-indigo-200 bg-white text-xs"
                            />
                          </div>
                          <p className="text-[11px] text-indigo-800 bg-white/70 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                            Por ser garantía, esta orden no se agregará a Cuentas por Cobrar.
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tipo de Trabajo Principal</label>
                    <select
                      value={editForm.serviceType}
                      onChange={(e) => setEditForm({ ...editForm, serviceType: e.target.value as WorkshopServiceType })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 font-bold text-amber-700 text-xs"
                    >
                      {serviceTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <ServiceTechnicianSelector
                      technicians={technicians}
                      selectedId={editForm.assignedTechnicianId}
                      selectedName={editForm.assignedTechnician}
                      selectedPhone={editForm.assignedTechnicianPhone}
                      onChange={(next) => {
                        setEditForm((prev) => ({
                          ...prev,
                          assignedTechnicianId: next.id,
                          assignedTechnician: next.name,
                          assignedTechnicianPhone: next.phone,
                        }));
                        setEditServiceTech(next.name);
                        setEditServiceTechId(next.id);
                      }}
                      onOpenCreateTech={(prefill) =>
                        handleOpenCreateTechModal({ kind: 'edit-order' }, prefill)
                      }
                      onOpenEditTech={(tech) => handleOpenEditTechModal(tech, 'edit')}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Entrega Estimada</label>
                    <input
                      type="text"
                      value={editForm.estimatedDelivery}
                      onChange={(e) => setEditForm({ ...editForm, estimatedDelivery: e.target.value })}
                      placeholder="Ej. Hoy 5:00 PM"
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {editForm.entryType === 'ASIENTO'
                      ? 'Descripción del Trabajo por Hacerle al Asiento *'
                      : 'Falla / Motivo de Ingreso'}
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.reportedIssue}
                    onChange={(e) => setEditForm({ ...editForm, reportedIssue: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Diagnóstico Técnico y Observaciones Actualizadas
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.diagnosis}
                    onChange={(e) => setEditForm({ ...editForm, diagnosis: e.target.value })}
                    placeholder="Detalles técnicos de fallas encontradas al desmontar..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer with Financial Summary */}
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span>
                    Repuestos: <strong className="font-mono text-slate-800">{formatUSD(editForm.selectedParts.reduce((s, p) => s + p.total, 0))}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Mano de Obra: <strong className="font-mono text-slate-800">{formatUSD(editForm.servicesList.length > 0 ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0) : editForm.laborCost)}</strong>
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs uppercase font-bold text-slate-500">Total Liquidado:</span>
                  <span className="text-xl font-bold font-mono text-slate-950">
                    {formatUSD(
                      editForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                        (editForm.servicesList.length > 0
                          ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : Number(editForm.laborCost || 0))
                    )}
                  </span>
                  <span className="text-xs font-bold text-emerald-700 font-mono">
                    {formatBs(
                      (editForm.selectedParts.reduce((s, p) => s + p.total, 0) +
                        (editForm.servicesList.length > 0
                          ? editForm.servicesList.reduce((s, srv) => s + srv.cost, 0)
                          : Number(editForm.laborCost || 0))) *
                        rate
                    )}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">a tasa BCV (Bs. {rate.toFixed(2)})</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2.5 text-slate-700 hover:bg-slate-200 rounded-xl font-semibold text-xs cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveEditOrder(false)}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4 text-amber-400" />
                  <span>Guardar Cambios</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveEditOrder(true)}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                  title="Guarda los cambios y abre WhatsApp con el presupuesto actualizado"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Guardar y Notificar WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Pre-guardar o Editar Técnico con sus Datos */}
      {isTechModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm font-display">
                  {editingTechRecord ? 'Editar Datos del Técnico' : 'Pre-guardar Técnico en Taller'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTechModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickTech} className="p-5 space-y-3.5 text-xs">
              {techModalError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{techModalError}</span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={techForm.name}
                  onChange={(e) => setTechForm({ ...techForm, name: e.target.value })}
                  placeholder="Ej. Jairo Pérez"
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp / Celular *</label>
                  <input
                    type="tel"
                    required
                    value={techForm.phone}
                    onChange={(e) => setTechForm({ ...techForm, phone: e.target.value })}
                    placeholder="Ej. 04141234567"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cédula</label>
                  <input
                    type="text"
                    value={techForm.documentId}
                    onChange={(e) => setTechForm({ ...techForm, documentId: e.target.value })}
                    placeholder="Ej. V-20123456"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Especialidad</label>
                  <input
                    type="text"
                    value={techForm.specialty}
                    onChange={(e) => setTechForm({ ...techForm, specialty: e.target.value })}
                    placeholder="Ej. Mecánica General, Tapicería"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">% Comisión Asignada *</label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      required
                      value={techForm.commissionRate}
                      onChange={(e) =>
                        setTechForm({ ...techForm, commissionRate: Number(e.target.value) })
                      }
                      className="w-full p-2.5 pr-8 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono font-bold"
                    />
                    <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notas (Opcional)</label>
                <input
                  type="text"
                  value={techForm.notes}
                  onChange={(e) => setTechForm({ ...techForm, notes: e.target.value })}
                  placeholder="Datos de Pago Móvil, horario, observaciones..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTechModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingTechRecord ? 'Guardar Cambios' : 'Guardar y Seleccionar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Abonos y Pago Total de Orden de Servicio */}
      {paymentModalOrder && (() => {
        const ordRate = paymentModalOrder.bcvRate || rate;
        const paySummary = getServiceOrderPaymentSummary(paymentModalOrder, ordRate);
        const paymentsHistory = Array.isArray(paymentModalOrder.payments)
          ? paymentModalOrder.payments
          : [];
        const rawInputVal = parseFloat(paymentAmountInput) || 0;
        const convertedUSD =
          paymentCurrencyMode === 'BS'
            ? Math.round((rawInputVal / (rate || 1)) * 100) / 100
            : Math.round(rawInputVal * 100) / 100;
        const convertedBs =
          paymentCurrencyMode === 'BS'
            ? Math.round(rawInputVal * 100) / 100
            : Math.round(rawInputVal * rate * 100) / 100;

        return (
          <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-sm sm:text-base font-display truncate">
                        Pagos y Abonos · Orden #{paymentModalOrder.orderNumber}
                      </h3>
                      {paySummary.paymentStatus === 'PAGADO' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold text-[10px]">
                          PAGADO TOTAL
                        </span>
                      ) : paySummary.paymentStatus === 'ABONO' ? (
                        <span className="px-2 py-0.5 rounded bg-blue-500 text-white font-bold text-[10px]">
                          CON ABONO
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-rose-500 text-white font-bold text-[10px]">
                          PENDIENTE
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 truncate">
                      {paymentModalOrder.customerName} ·{' '}
                      {paymentModalOrder.entryType === 'ASIENTO'
                        ? `Asiento (${paymentModalOrder.motorcycle.model})`
                        : `${paymentModalOrder.motorcycle.brand} ${paymentModalOrder.motorcycle.model} (${paymentModalOrder.motorcycle.plate})`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentModalOrderId(null)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-5 text-xs">
                {/* Summary 3-card strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Total de la Orden
                    </span>
                    <span className="text-base font-bold font-mono text-slate-950 block mt-0.5">
                      {formatUSD(paySummary.totalUSD)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-600">
                      {formatBs(paySummary.totalBs)}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      Total Abonado / Pagado
                    </span>
                    <span className="text-base font-bold font-mono text-emerald-900 block mt-0.5">
                      {formatUSD(paySummary.paidUSD)}
                    </span>
                    <span className="text-[11px] font-mono text-emerald-700">
                      {formatBs(paySummary.paidBs)}
                    </span>
                  </div>

                  <div
                    className={`p-3 rounded-xl border ${
                      paySummary.remainingUSD > 0
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase block ${
                        paySummary.remainingUSD > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      Saldo Restante
                    </span>
                    <span
                      className={`text-base font-bold font-mono block mt-0.5 ${
                        paySummary.remainingUSD > 0 ? 'text-amber-950' : 'text-emerald-900'
                      }`}
                    >
                      {formatUSD(paySummary.remainingUSD)}
                    </span>
                    <span
                      className={`text-[11px] font-mono ${
                        paySummary.remainingUSD > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatBs(paySummary.remainingBs)}
                    </span>
                  </div>
                </div>

                {/* Form to record new Abono or Mark as Fully Paid */}
                {paySummary.paymentStatus === 'PAGADO' ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-emerald-900">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                      <div>
                        <p className="font-bold text-sm">
                          Esta orden está pagada en su totalidad.
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          {paymentsHistory.length > 0
                            ? 'Si necesitas corregir algún abono o revertir el pago, puedes eliminarlo en el historial inferior.'
                            : 'Puedes revertir el estado a pendiente si necesitas registrar un abono diferente.'}
                        </p>
                      </div>
                    </div>
                    {paymentsHistory.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          updateServiceOrder(paymentModalOrder.id, {
                            paymentStatus: 'PENDIENTE',
                            paidAmountUSD: 0,
                            paidAmountBs: 0,
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 font-bold text-xs cursor-pointer shrink-0"
                      >
                        Marcar como Pendiente
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
                    {/* Action mode / destination switch */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalMode('ABONO');
                          setEditingDirectPaymentId(null);
                          setPaymentModalError(null);
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          paymentModalMode === 'ABONO'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Abono Parcial</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalMode('PAGADO');
                          setEditingDirectPaymentId(null);
                          setPaymentModalError(null);
                          setPaymentAmountInput(
                            paymentCurrencyMode === 'BS'
                              ? paySummary.remainingBs > 0
                                ? paySummary.remainingBs.toFixed(2)
                                : ''
                              : paySummary.remainingUSD > 0
                              ? paySummary.remainingUSD.toFixed(2)
                              : ''
                          );
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          paymentModalMode === 'PAGADO'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Pagado Total</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalMode('TECNICO');
                          setEditingDirectPaymentId(null);
                          setPaymentModalError(null);
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          paymentModalMode === 'TECNICO'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-amber-50'
                        }`}
                      >
                        <User className="w-3.5 h-3.5 text-amber-500" />
                        <span>Cobrado por técnico</span>
                      </button>
                    </div>

                    {paymentModalMode === 'TECNICO' ? (
                      <TechnicianDirectCollectionForm
                        order={paymentModalOrder}
                        defaultAmountUSD={paySummary.remainingUSD}
                        onSuccess={(msg) => {
                          setEditSuccessMessage(msg);
                          setTimeout(() => setEditSuccessMessage(null), 5000);
                          setPaymentModalMode('ABONO');
                        }}
                      />
                    ) : (
                    <form onSubmit={handleSubmitOrderPayment} className="space-y-3.5">

                    {paymentModalError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{paymentModalError}</span>
                      </div>
                    )}

                    {/* Currency selector */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 text-xs">
                        Moneda del pago (Tasa BCV: Bs. {rate.toFixed(2)}):
                      </span>
                      <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentCurrencyMode('USD');
                            if (isBsPaymentMethod(paymentMethod)) {
                              setPaymentMethod('Dólares Efectivo (USD)');
                            }
                            if (paymentModalMode === 'PAGADO' && paySummary.remainingUSD > 0) {
                              setPaymentAmountInput(paySummary.remainingUSD.toFixed(2));
                            }
                          }}
                          className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                            paymentCurrencyMode === 'USD'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Divisas ($ USD)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentCurrencyMode('BS');
                            if (!isBsPaymentMethod(paymentMethod)) {
                              setPaymentMethod('Pago Móvil');
                            }
                            if (paymentModalMode === 'PAGADO' && paySummary.remainingBs > 0) {
                              setPaymentAmountInput(paySummary.remainingBs.toFixed(2));
                            }
                          }}
                          className={`px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                            paymentCurrencyMode === 'BS'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Bolívares (Bs)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {paymentCurrencyMode === 'BS'
                            ? paymentModalMode === 'PAGADO'
                              ? 'Monto a Liquidar (Bs.)'
                              : 'Monto del Abono (Bs.) *'
                            : paymentModalMode === 'PAGADO'
                            ? 'Monto a Liquidar ($ USD)'
                            : 'Monto del Abono ($ USD) *'}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={paymentAmountInput}
                          onChange={(e) => setPaymentAmountInput(e.target.value)}
                          placeholder={
                            paymentCurrencyMode === 'BS'
                              ? paySummary.remainingBs.toFixed(2)
                              : paySummary.remainingUSD.toFixed(2)
                          }
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm focus:outline-hidden focus:border-blue-500"
                        />
                        {rawInputVal > 0 && (
                          <span className="text-[11px] font-mono text-emerald-700 font-semibold block mt-1">
                            {paymentCurrencyMode === 'BS'
                              ? `Equiv. BCV: ${formatUSD(convertedUSD)}`
                              : `Equiv. BCV: ${formatBs(convertedBs)}`}
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Método de Pago *
                        </label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => {
                            const m = e.target.value as PaymentMethod;
                            setPaymentMethod(m);
                            const nextCurr: PaymentCurrencyMode = isBsPaymentMethod(m) ? 'BS' : 'USD';
                            setPaymentCurrencyMode(nextCurr);
                            if (paymentModalMode === 'PAGADO') {
                              setPaymentAmountInput(
                                nextCurr === 'BS'
                                  ? paySummary.remainingBs > 0
                                    ? paySummary.remainingBs.toFixed(2)
                                    : ''
                                  : paySummary.remainingUSD > 0
                                  ? paySummary.remainingUSD.toFixed(2)
                                  : ''
                              );
                            }
                          }}
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-xs"
                        >
                          {SERVICE_PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {paymentMethod === 'Pago Móvil' && (
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Cuenta Destino Pago Móvil
                          </label>
                          <select
                            value={paymentPagoMovilAccount}
                            onChange={(e) =>
                              setPaymentPagoMovilAccount(e.target.value as PagoMovilAccountOption)
                            }
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                          >
                            <option value="BANESCO_PERSONAL">Banesco Personal</option>
                            <option value="PROVINCIAL">Provincial</option>
                            <option value="BANESCO_SMCC">SMCC Banesco (4333)</option>
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Referencia / Comprobante (Opcional)
                        </label>
                        <input
                          type="text"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="Ej. Ref. 049218"
                          className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>

                      <div className={paymentMethod === 'Pago Móvil' ? 'sm:col-span-2' : ''}>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nota / Observación (Opcional)
                        </label>
                        <input
                          type="text"
                          value={paymentNotes}
                          onChange={(e) => setPaymentNotes(e.target.value)}
                          placeholder="Ej. Abono en efectivo en mostrador, pago final al retirar..."
                          className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={paymentSyncTreasury}
                          onChange={(e) => setPaymentSyncTreasury(e.target.checked)}
                          className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                        />
                        <span>Registrar ingreso automáticamente en Tesorería</span>
                      </label>

                      <button
                        type="submit"
                        className={`px-4 py-2 rounded-xl font-bold text-xs text-white shadow-xs cursor-pointer flex items-center gap-1.5 ${
                          paymentModalMode === 'PAGADO'
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        {paymentModalMode === 'PAGADO' ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Confirmar Pago Total</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4" />
                            <span>Guardar Abono</span>
                          </>
                        )}
                      </button>
                    </div>
                    </form>
                    )}
                  </div>
                )}

                {/* Inline Edit Modal for Direct Technician Collection */}
                {editingDirectPaymentId && paymentModalOrder && (() => {
                  const targetPay = paymentsHistory.find((p) => p.id === editingDirectPaymentId);
                  if (!targetPay) return null;
                  return (
                    <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-900">
                          {targetPay.destination === 'TECNICO_DEUDA_USD' && targetPay.directCollection
                            ? 'Editar Cobro por Técnico'
                            : 'Editar Abono · Marcar como Cobrado por Técnico'}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setEditingDirectPaymentId(null)}
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <TechnicianDirectCollectionForm
                        order={paymentModalOrder}
                        editingPayment={targetPay}
                        onCancel={() => setEditingDirectPaymentId(null)}
                        onSuccess={(msg) => {
                          setEditingDirectPaymentId(null);
                          setEditSuccessMessage(msg);
                          setTimeout(() => setEditSuccessMessage(null), 4500);
                        }}
                      />
                    </div>
                  );
                })()}

                {/* Payment History */}
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                    <span>Historial de Abonos y Pagos ({paymentsHistory.length})</span>
                  </h4>

                  {paymentsHistory.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                      Aún no se han registrado abonos ni pagos en esta orden.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                      {paymentsHistory.map((pay) => {
                        const isDirect = pay.destination === 'TECNICO_DEUDA_USD' && pay.directCollection;
                        const dc = pay.directCollection;
                        const dcDerived = dc ? deriveDirectCollectionStatus(dc) : null;
                        const isReversed = Boolean(dc?.reversedAt);
                        return (
                        <div
                          key={pay.id}
                          className={`p-3 flex flex-col gap-2 ${
                            isReversed ? 'bg-slate-50 opacity-70' : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-mono font-bold text-xs ${
                                  isReversed ? 'text-slate-400 line-through' : 'text-emerald-800'
                                }`}
                              >
                                {pay.currencyMode === 'BS'
                                  ? `${formatBs(pay.amountBs)} (${formatUSD(pay.amountUSD)})`
                                  : `${formatUSD(pay.amountUSD)} (${formatBs(pay.amountBs)})`}
                              </span>
                              {isDirect && dc ? (
                                <>
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[10px]">
                                    Cobrado por {dc.technicianName} (Deuda USD)
                                  </span>
                                  {dcDerived && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                      {getDebtStatusLabel(dcDerived.status)}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                                  {pay.paymentMethod}
                                </span>
                              )}
                              {(dc?.paymentConcept || pay.paymentConcept) && (
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold text-[10px] border ${
                                    (dc?.paymentConcept || pay.paymentConcept) === 'REPUESTOS'
                                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  }`}
                                >
                                  {getPaymentConceptLabel(dc?.paymentConcept || pay.paymentConcept)}
                                </span>
                              )}
                              {!isDirect && pay.treasuryAccountName && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]">
                                  Tesorería: {pay.treasuryAccountName}
                                </span>
                              )}
                            </div>
                            {isDirect && dc && (
                              <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                                Cobrado {formatUSD(dc.collectedAmountUSD)} − Com. {formatUSD(dc.commissionAmountUSD)} ={' '}
                                <strong className="text-slate-900">Deuda neta {formatUSD(dc.netDebtUSD)}</strong>
                                {dc.technicianCreditUSD > 0 ? ` · Saldo favor com. ${formatUSD(dc.technicianCreditUSD)}` : ''}
                                {isReversed && dc.reversedReason ? ` · Reverso: ${dc.reversedReason}` : ''}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span>
                                {new Date(pay.date).toLocaleString('es-VE', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}
                              </span>
                              {pay.reference && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">Ref: {pay.reference}</span>
                                </>
                              )}
                              {pay.notes && (
                                <>
                                  <span>·</span>
                                  <span className="italic">{pay.notes}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-1">
                            {isDirect && dc ? (
                              !isReversed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setEditingDirectPaymentId(pay.id)}
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                                    title="Editar cobro o comisión"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {(dc.paidToBusinessUSD || 0) <= 0.009 &&
                                    (dc.weeklyDeductedUSD || 0) <= 0.009 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setReversingDirectPaymentId(pay.id);
                                          setReverseDirectReason('');
                                          setReverseDirectError(null);
                                        }}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                        title="Reversar cobro por técnico (con motivo)"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                </>
                              )
                            ) : confirmDeletePaymentId === pay.id ? (
                              <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 p-1 rounded-lg">
                                <span className="text-[10px] text-rose-700 font-semibold px-1">
                                  ¿Eliminar?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOrderPayment(paymentModalOrder.id, pay.id)}
                                  className="px-2 py-0.5 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Sí
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePaymentId(null)}
                                  className="p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    editingRegularPaymentId === pay.id
                                      ? handleCancelEditRegularPayment()
                                      : handleStartEditRegularPayment(pay)
                                  }
                                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                    editingRegularPaymentId === pay.id
                                      ? 'bg-slate-900 text-white'
                                      : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                  title={
                                    editingRegularPaymentId === pay.id
                                      ? 'Cerrar edición del abono'
                                      : 'Editar abono (monto, moneda, método, fecha, referencia o nota)'
                                  }
                                >
                                  {editingRegularPaymentId === pay.id ? (
                                    <X className="w-3.5 h-3.5" />
                                  ) : (
                                    <Edit3 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRegularPaymentId(null);
                                    setEditingDirectPaymentId(pay.id);
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer transition-colors"
                                  title="Marcar como cobrado por técnico (Mano de obra o Repuestos)"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePaymentId(pay.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                                  title="Eliminar pago y revertir movimiento de tesorería"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                          </div>

                          {!isDirect && editingRegularPaymentId === pay.id && (() => {
                            const prevRate = parseFloat(editOpRate) > 0 ? parseFloat(editOpRate) : pay.bcvRate || rate || 1;
                            const prevAmt = parseFloat(editOpAmount) || 0;
                            const prevOther =
                              editOpCurrencyMode === 'BS'
                                ? formatUSD(prevRate > 0 ? prevAmt / prevRate : 0)
                                : formatBs(prevAmt * prevRate);
                            return (
                              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-300 space-y-2.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 text-[11px] uppercase tracking-wider">
                                    Editar Abono
                                  </span>
                                  <div className="inline-flex rounded-lg bg-white p-0.5 border border-emerald-200">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (editOpCurrencyMode !== 'USD') {
                                          const curBs = parseFloat(editOpAmount) || 0;
                                          const rVal = parseFloat(editOpRate) > 0 ? parseFloat(editOpRate) : rate || 1;
                                          setEditOpCurrencyMode('USD');
                                          setEditOpAmount((rVal > 0 ? curBs / rVal : 0).toFixed(2));
                                        }
                                      }}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                        editOpCurrencyMode === 'USD'
                                          ? 'bg-emerald-600 text-white'
                                          : 'text-slate-600 hover:text-slate-900'
                                      }`}
                                    >
                                      USD ($)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (editOpCurrencyMode !== 'BS') {
                                          const curUsd = parseFloat(editOpAmount) || 0;
                                          const rVal = parseFloat(editOpRate) > 0 ? parseFloat(editOpRate) : rate || 1;
                                          setEditOpCurrencyMode('BS');
                                          setEditOpAmount((curUsd * rVal).toFixed(2));
                                        }
                                      }}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                        editOpCurrencyMode === 'BS'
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
                                      Monto ({editOpCurrencyMode === 'BS' ? 'Bs.' : 'USD'}) *
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={editOpAmount}
                                      onChange={(e) => setEditOpAmount(e.target.value)}
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900 bg-white"
                                    />
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      Equiv. {prevOther}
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
                                      value={editOpRate}
                                      onChange={(e) => setEditOpRate(e.target.value)}
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-slate-900 bg-white"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                      Fecha *
                                    </label>
                                    <input
                                      type="date"
                                      value={editOpDate}
                                      onChange={(e) => setEditOpDate(e.target.value)}
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                    />
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                      Método de Pago
                                    </label>
                                    <select
                                      value={editOpMethod}
                                      onChange={(e) => {
                                        const nextMethod = e.target.value as PaymentMethod;
                                        setEditOpMethod(nextMethod);
                                        setEditOpTreasuryAccountId(
                                          findOrderMatchingAccountId(nextMethod, editOpPagoMovilAccount)
                                        );
                                      }}
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                    >
                                      {SERVICE_PAYMENT_METHODS.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                      Cuenta Destino (Tesorería)
                                    </label>
                                    <select
                                      value={editOpTreasuryAccountId}
                                      onChange={(e) => {
                                        const accId = e.target.value;
                                        setEditOpTreasuryAccountId(accId);
                                        const acc = treasuryAccounts.find((a) => a.id === accId);
                                        if (editOpMethod === 'Pago Móvil' && acc) {
                                          if (/provincial/i.test(acc.name)) {
                                            setEditOpPagoMovilAccount('PROVINCIAL');
                                          } else if (/smcc|4333/i.test(`${acc.name} ${acc.accountNumber || ''}`)) {
                                            setEditOpPagoMovilAccount('BANESCO_SMCC');
                                          } else {
                                            setEditOpPagoMovilAccount('BANESCO_PERSONAL');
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
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                      Concepto
                                    </label>
                                    <select
                                      value={editOpConcept}
                                      onChange={(e) =>
                                        setEditOpConcept(e.target.value as ServiceOrderPaymentConcept | '')
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                    >
                                      <option value="">General</option>
                                      <option value="MANO_DE_OBRA">Mano de Obra</option>
                                      <option value="REPUESTOS">Repuestos</option>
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
                                      value={editOpReference}
                                      onChange={(e) => setEditOpReference(e.target.value)}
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
                                      value={editOpNotes}
                                      onChange={(e) => setEditOpNotes(e.target.value)}
                                      placeholder="Observación opcional"
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                    />
                                  </div>
                                </div>

                                <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={editOpSyncTreasury}
                                    onChange={(e) => setEditOpSyncTreasury(e.target.checked)}
                                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                  />
                                  <span>Sincronizar este abono en Tesorería y Finanzas</span>
                                </label>

                                {editOpError && (
                                  <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                                    {editOpError}
                                  </p>
                                )}

                                <div className="flex items-center justify-end gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={handleCancelEditRegularPayment}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEditRegularPayment(paymentModalOrder, pay)}
                                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-xs"
                                  >
                                    Guardar Cambios
                                  </button>
                                </div>
                              </div>
                            );
                          })()}

                          {reversingDirectPaymentId === pay.id && (
                            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
                              <input
                                type="text"
                                value={reverseDirectReason}
                                onChange={(e) => setReverseDirectReason(e.target.value)}
                                placeholder="Motivo del reverso *"
                                className="flex-1 px-2.5 py-1.5 rounded border border-rose-300 bg-white text-xs"
                              />
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = reverseTechnicianDirectCollection(
                                      paymentModalOrder.id,
                                      pay.id,
                                      reverseDirectReason
                                    );
                                    if (!res.success) {
                                      setReverseDirectError(res.error || 'No se pudo reversar.');
                                      return;
                                    }
                                    setReversingDirectPaymentId(null);
                                    setReverseDirectReason('');
                                    setReverseDirectError(null);
                                    setEditSuccessMessage(
                                      `Cobro directo de orden #${paymentModalOrder.orderNumber} reversado.`
                                    );
                                    setTimeout(() => setEditSuccessMessage(null), 4000);
                                  }}
                                  className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[11px] cursor-pointer"
                                >
                                  Confirmar reverso
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReversingDirectPaymentId(null);
                                    setReverseDirectError(null);
                                  }}
                                  className="px-2 py-1.5 text-slate-600 text-[11px] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                              {reverseDirectError && (
                                <p className="text-[11px] text-rose-700 sm:w-full">{reverseDirectError}</p>
                              )}
                            </div>
                          )}
                        </div>
                      );})}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const { message, url } = buildServiceStatusWhatsAppMessage(
                      paymentModalOrder,
                      settings
                    );
                    setWhatsappModalData({
                      title: `Estado de Pago Orden #${paymentModalOrder.orderNumber}`,
                      message,
                      url,
                      phone: paymentModalOrder.customerPhone,
                      recipientName: paymentModalOrder.customerName,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Enviar Estado por WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentModalOrderId(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Orden Rápida (Trabajos Fuera del Taller) */}
      {isQuickOrderModalOpen && (() => {
        const quickLaborUSD = Math.max(0, parseFloat(quickOrderForm.laborCost) || 0);
        const quickPartsUSD = quickOrderForm.selectedParts.reduce((s, p) => s + p.total, 0);
        const quickTotalUSD = Math.round((quickLaborUSD + quickPartsUSD) * 100) / 100;
        const quickTotalBs = Math.round(quickTotalUSD * rate * 100) / 100;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl border border-amber-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between border-b-2 border-amber-500">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm font-display">
                      Orden Rápida · Trabajo Fuera del Taller
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Registra arreglos express sin ficha de ingreso (sin placa, km ni gasolina obligatorios)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQuickOrderModalOpen(false)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitQuickOrder} className="p-5 overflow-y-auto space-y-4 text-xs">
                {quickOrderError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between gap-2 text-xs font-medium">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{quickOrderError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuickOrderError(null)}
                      className="p-0.5 hover:bg-rose-100 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* 1. Trabajo Rápido + Mano de Obra */}
                <div className="space-y-2.5 pb-4 border-b border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      <span>1. Trabajo Realizado y Mano de Obra</span>
                    </span>
                    <select
                      value={quickOrderForm.serviceType}
                      onChange={(e) =>
                        setQuickOrderForm((prev) => ({
                          ...prev,
                          serviceType: e.target.value as WorkshopServiceType,
                        }))
                      }
                      className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700"
                    >
                      {mechanicServiceTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick one-click chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_EXPRESS_PRESETS.map((preset) => {
                      const isActive = quickOrderForm.workDescription === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => handleQuickOrderSelectPreset(preset)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                              : 'bg-amber-50/70 hover:bg-amber-100 text-amber-950 border-amber-200'
                          }`}
                        >
                          {preset.name}{' '}
                          <span className="font-mono font-bold">({formatUSD(preset.cost)})</span>
                        </button>
                      );
                    })}
                    {customServicePresets
                      .filter((p) => p.scope !== 'ASIENTO')
                      .slice(0, 6)
                      .map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            handleQuickOrderSelectPreset({
                              name: preset.name,
                              cost: preset.cost,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200 cursor-pointer"
                        >
                          {preset.name}{' '}
                          <span className="font-mono font-bold">({formatUSD(preset.cost)})</span>
                        </button>
                      ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                    <div className="sm:col-span-8">
                      <label className="block font-bold text-slate-800 mb-1">
                        Descripción del trabajo rápido *
                      </label>
                      <input
                        type="text"
                        required
                        value={quickOrderForm.workDescription}
                        onChange={(e) => {
                          setQuickOrderError(null);
                          setQuickOrderForm((prev) => ({ ...prev, workDescription: e.target.value }));
                        }}
                        placeholder="Ej. Cambio de aceite y tensar cadena afuera..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 bg-white focus:outline-hidden focus:border-amber-500 text-xs font-medium text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block font-bold text-slate-800 mb-1">
                        Mano de Obra (USD $)
                      </label>
                      <div className="flex items-center bg-white border border-slate-300 rounded-lg px-2.5 py-2 focus-within:border-amber-500">
                        <span className="text-slate-400 font-mono font-bold mr-1">$</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={quickOrderForm.laborCost}
                          onChange={(e) => {
                            setQuickOrderError(null);
                            setQuickOrderForm((prev) => ({ ...prev, laborCost: e.target.value }));
                          }}
                          placeholder="0.00"
                          className="w-full font-mono font-bold text-sm text-slate-900 focus:outline-hidden"
                        />
                      </div>
                      {quickLaborUSD > 0 && (
                        <span className="text-[10px] font-mono text-emerald-700 font-semibold block mt-0.5">
                          = {formatBs(quickLaborUSD * rate)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Repuestos opcionales */}
                <div className="space-y-2.5 pb-4 border-b border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Boxes className="w-3.5 h-3.5 text-amber-600" />
                      <span>2. Repuestos / Insumos ({quickOrderForm.selectedParts.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickPartsPicker((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-600" />
                      <span>{showQuickPartsPicker ? 'Ocultar buscador' : 'Agregar repuesto'}</span>
                    </button>
                  </div>

                  {showQuickPartsPicker && (
                    <ServicePartsPicker
                      products={products}
                      selectedParts={quickOrderForm.selectedParts}
                      bcvRate={rate}
                      onAddInventoryPart={handleQuickAddInventoryPart}
                      onAddCustomPart={handleQuickAddCustomPart}
                    />
                  )}

                  {quickOrderForm.selectedParts.length > 0 && (
                    <SelectedPartsTable
                      parts={quickOrderForm.selectedParts}
                      products={products}
                      bcvRate={rate}
                      onUpdateQty={handleQuickUpdatePartQty}
                      onUpdatePrice={handleQuickUpdatePartPrice}
                      onUpdatePhoto={handleQuickUpdatePartPhoto}
                      onRemove={handleQuickRemovePart}
                    />
                  )}
                </div>

                {/* 3. Cliente y Moto (Opcional) */}
                <div className="space-y-3 pb-4 border-b border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-amber-600" />
                      <span>3. Cliente y Moto (Opcional)</span>
                    </span>
                    <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setQuickCustomerMode('walkin')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          quickCustomerMode === 'walkin'
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Rápido / Mostrador
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickCustomerMode('existing')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                          quickCustomerMode === 'existing'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Buscar Cliente Registrado
                      </button>
                    </div>
                  </div>

                  {quickCustomerMode === 'existing' ? (
                    <ServiceCustomerSelector
                      customers={customers}
                      mode="existing"
                      onModeChange={(nextMode) => {
                        if (nextMode === 'new') setQuickCustomerMode('walkin');
                      }}
                      defaultCity={settings.city}
                      phoneRequired={false}
                      value={{
                        customerId: quickOrderForm.customerId,
                        customerName: quickOrderForm.customerName,
                        customerPhone: quickOrderForm.customerPhone,
                        customerDocument: quickOrderForm.customerDocument,
                        customerCity: quickOrderForm.customerCity,
                        customerAddress: quickOrderForm.customerAddress,
                      }}
                      onChange={(next) =>
                        setQuickOrderForm((prev) => ({
                          ...prev,
                          customerId: next.customerId,
                          customerName: next.customerName,
                          customerPhone: next.customerPhone,
                          customerDocument: next.customerDocument,
                          customerCity: next.customerCity,
                          customerAddress: next.customerAddress,
                        }))
                      }
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nombre del Cliente (opcional)
                        </label>
                        <input
                          type="text"
                          value={quickOrderForm.customerName}
                          onChange={(e) =>
                            setQuickOrderForm((prev) => ({
                              ...prev,
                              customerId: '',
                              customerName: e.target.value,
                            }))
                          }
                          placeholder="Vacío = Cliente Rápido"
                          className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          WhatsApp / Teléfono (opcional)
                        </label>
                        <input
                          type="tel"
                          value={quickOrderForm.customerPhone}
                          onChange={(e) =>
                            setQuickOrderForm((prev) => ({ ...prev, customerPhone: e.target.value }))
                          }
                          placeholder="Ej. 04141234567"
                          className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Moto / Modelo (opcional)
                      </label>
                      <input
                        type="text"
                        value={quickOrderForm.motoRef}
                        onChange={(e) =>
                          setQuickOrderForm((prev) => ({ ...prev, motoRef: e.target.value }))
                        }
                        placeholder="Ej. Bera SBR 150, Empire Horse, TX 200..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Placa (opcional)
                      </label>
                      <input
                        type="text"
                        value={quickOrderForm.plate}
                        onChange={(e) =>
                          setQuickOrderForm((prev) => ({ ...prev, plate: e.target.value.toUpperCase() }))
                        }
                        placeholder="Ej. AE8C90G"
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-mono uppercase text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Técnico asignado */}
                <div className="pb-4 border-b border-slate-200">
                  <ServiceTechnicianSelector
                    technicians={technicians}
                    selectedId={quickOrderForm.assignedTechnicianId}
                    selectedName={quickOrderForm.assignedTechnician}
                    selectedPhone={quickOrderForm.assignedTechnicianPhone}
                    onChange={(next) =>
                      setQuickOrderForm((prev) => ({
                        ...prev,
                        assignedTechnicianId: next.id,
                        assignedTechnician: next.name,
                        assignedTechnicianPhone: next.phone,
                      }))
                    }
                    onOpenCreateTech={(prefillName) =>
                      handleOpenCreateTechModal({ kind: 'quick-order' }, prefillName)
                    }
                    onOpenEditTech={(tech) => handleOpenEditTechModal(tech, 'quick')}
                  />
                </div>

                {/* 5. Estado y Cobro Inmediato */}
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1.5">Estado de la Orden</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { value: 'ENTREGADA', label: 'Entregada (Lista)' },
                            { value: 'CULMINADA', label: 'Culminada' },
                            { value: 'EN_PROCESO', label: 'En Proceso' },
                            { value: 'CREADA', label: 'En Espera' },
                          ] as Array<{ value: ServiceOrderStatus; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setQuickOrderForm((prev) => ({ ...prev, status: opt.value }))
                            }
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              quickOrderForm.status === opt.value
                                ? 'bg-slate-900 text-amber-400 border-slate-900'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-800 mb-1.5">Estado del Cobro</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setQuickOrderForm((prev) => ({ ...prev, paymentMode: 'PAGADO' }))
                          }
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            quickOrderForm.paymentMode === 'PAGADO'
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          Pagado Ahora
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setQuickOrderForm((prev) => ({ ...prev, paymentMode: 'PENDIENTE' }))
                          }
                          className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            quickOrderForm.paymentMode === 'PENDIENTE'
                              ? 'bg-rose-600 text-white border-rose-700'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          Pendiente de Pago
                        </button>
                      </div>
                    </div>
                  </div>

                  {quickOrderForm.paymentMode === 'PAGADO' && (
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-emerald-950 mb-1">
                            Método de Pago
                          </label>
                          <select
                            value={quickOrderForm.paymentMethod}
                            onChange={(e) =>
                              setQuickOrderForm((prev) => ({
                                ...prev,
                                paymentMethod: e.target.value as PaymentMethod,
                              }))
                            }
                            className="w-full p-2 rounded-lg border border-emerald-300 bg-white text-xs font-semibold text-slate-900"
                          >
                            {SERVICE_PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>

                        {quickOrderForm.paymentMethod === 'Pago Móvil' ? (
                          <div>
                            <label className="block font-semibold text-emerald-950 mb-1">
                              Cuenta Pago Móvil
                            </label>
                            <select
                              value={quickOrderForm.pagoMovilAccount}
                              onChange={(e) =>
                                setQuickOrderForm((prev) => ({
                                  ...prev,
                                  pagoMovilAccount: e.target.value as PagoMovilAccountOption,
                                }))
                              }
                              className="w-full p-2 rounded-lg border border-emerald-300 bg-white text-xs font-semibold text-slate-900"
                            >
                              <option value="BANESCO_PERSONAL">Banesco Personal</option>
                              <option value="PROVINCIAL">Provincial</option>
                              <option value="BANESCO_SMCC">SMCC Banesco (4333)</option>
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className="block font-semibold text-emerald-950 mb-1">
                              Referencia (opcional)
                            </label>
                            <input
                              type="text"
                              value={quickOrderForm.paymentReference}
                              onChange={(e) =>
                                setQuickOrderForm((prev) => ({
                                  ...prev,
                                  paymentReference: e.target.value,
                                }))
                              }
                              placeholder="Nro. ref / nota"
                              className="w-full p-2 rounded-lg border border-emerald-300 bg-white text-xs font-mono"
                            />
                          </div>
                        )}
                      </div>

                      {quickOrderForm.paymentMethod === 'Pago Móvil' && (
                        <div>
                          <label className="block font-semibold text-emerald-950 mb-1">
                            Referencia Pago Móvil (opcional)
                          </label>
                          <input
                            type="text"
                            value={quickOrderForm.paymentReference}
                            onChange={(e) =>
                              setQuickOrderForm((prev) => ({
                                ...prev,
                                paymentReference: e.target.value,
                              }))
                            }
                            placeholder="Últimos 4-6 dígitos"
                            className="w-full p-2 rounded-lg border border-emerald-300 bg-white text-xs font-mono"
                          />
                        </div>
                      )}

                      <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-emerald-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quickOrderForm.syncToTreasury}
                          onChange={(e) =>
                            setQuickOrderForm((prev) => ({
                              ...prev,
                              syncToTreasury: e.target.checked,
                            }))
                          }
                          className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                        />
                        <span>Registrar ingreso automáticamente en Tesorería</span>
                      </label>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nota adicional (opcional)
                    </label>
                    <input
                      type="text"
                      value={quickOrderForm.notes}
                      onChange={(e) =>
                        setQuickOrderForm((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      placeholder="Observación rápida del trabajo..."
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
                    />
                  </div>
                </div>

                {/* Summary & Submit Bar */}
                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 -mx-5 -mb-5 px-5 py-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Total Orden Rápida
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono font-extrabold text-lg text-slate-950">
                        {formatUSD(quickTotalUSD)}
                      </span>
                      <span className="font-mono font-bold text-xs text-emerald-700">
                        ({formatBs(quickTotalBs)})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsQuickOrderModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Guardar Orden Rápida</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal: Vista Ampliada de Foto del Asiento */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 rounded-2xl border border-slate-700 shadow-2xl max-w-3xl w-full overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-bold text-white text-sm truncate">{lightboxPhoto.title}</h4>
                {lightboxPhoto.subtitle && (
                  <p className="text-xs text-slate-400 truncate">{lightboxPhoto.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
                title="Cerrar vista ampliada"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 bg-slate-950 flex items-center justify-center overflow-auto">
              <img
                key={getDisplayImageUrl(lightboxPhoto.src)}
                src={getDisplayImageUrl(lightboxPhoto.src)}
                alt={lightboxPhoto.title}
                referrerPolicy="no-referrer"
                onError={(e) => handleServicePhotoImgError(e, lightboxPhoto.src)}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
      {/* Modal: Historial Completo de Trabajos por Motocicleta */}
      <MotorcycleHistoryModal
        record={historyModalRecord}
        settings={settings}
        products={products}
        onClose={() => setHistoryModalPlate(null)}
        onCreateOrderForMoto={(record) => {
          setHistoryModalPlate(null);
          handleStartNewOrderForMoto(record);
        }}
        onEditMoto={(record) => {
          setHistoryModalPlate(null);
          setEditingMotoFromHistory(record);
          setActiveWorkshopTab('motorcycles');
        }}
        onEditOrder={(order) => {
          setHistoryModalPlate(null);
          handleOpenEditModal(order);
        }}
      />
    </div>
  );
};
