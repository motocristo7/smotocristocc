import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bike,
  Plus,
  Search,
  History,
  Wrench,
  User,
  Phone,
  Gauge,
  Calendar,
  FileDown,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  Clock,
  Wallet,
  Zap,
  AlertCircle,
  Hash,
  FileText,
  UserPlus,
  ShieldCheck,
} from 'lucide-react';
import {
  Customer,
  CustomerMotorcycle,
  ServiceOrder,
  BusinessSettings,
  Product,
  normalizeMotorcyclePlate,
  isRealMotorcyclePlate,
  isSeatUpholsteryOrder,
  getServiceOrderPaymentSummary,
} from '../../types';
import { formatUSD, formatBs } from '../../utils/whatsapp';
import { downloadServiceOrderPDF } from '../../utils/pdfInvoice';

export interface UnifiedMotorcycleRecord {
  key: string; // normalized plate or saved id
  motorcycleId?: string;
  isExplicitlySaved: boolean;
  plate: string;
  normPlate: string;
  brand: string;
  model: string;
  year?: number;
  color: string;
  mileage: number;
  serialChassis?: string;
  serialEngine?: string;
  notes?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerDocument?: string;
  orders: ServiceOrder[];
  totalVisits: number;
  totalSpentUSD: number;
  lastVisitDate?: string;
  updatedAt: string;
}

export function buildUnifiedMotorcycleRecords(
  customers: Customer[],
  serviceOrders: ServiceOrder[]
): UnifiedMotorcycleRecord[] {
  const byPlate = new Map<string, UnifiedMotorcycleRecord>();
  const customerById = new Map<string, Customer>();
  customers.forEach((c) => customerById.set(c.id, c));

  // 1. Seed with all explicitly saved motorcycles on customers
  for (const customer of customers) {
    const list = Array.isArray(customer.motorcycles) ? customer.motorcycles : [];
    for (const moto of list) {
      const normPlate = normalizeMotorcyclePlate(moto.plate);
      if (!normPlate) continue;
      const existing = byPlate.get(normPlate);
      const updatedAt = moto.updatedAt || moto.createdAt || customer.createdAt || '';
      if (!existing || updatedAt >= existing.updatedAt) {
        byPlate.set(normPlate, {
          key: normPlate,
          motorcycleId: moto.id,
          isExplicitlySaved: true,
          plate: moto.plate.trim().toUpperCase(),
          normPlate,
          brand: moto.brand || '',
          model: moto.model || '',
          year: moto.year,
          color: moto.color || '',
          mileage: Number(moto.mileage) || 0,
          serialChassis: moto.serialChassis,
          serialEngine: moto.serialEngine,
          notes: moto.notes,
          customerId: customer.id,
          customerName: customer.name,
          customerPhone: customer.phone || '',
          customerDocument: customer.documentId,
          orders: [],
          totalVisits: 0,
          totalSpentUSD: 0,
          lastVisitDate: undefined,
          updatedAt,
        });
      }
    }
  }

  // 2. Attach all non-seat service orders and synthesize records for historical plates not yet saved
  const motoOrders = serviceOrders
    .filter((o) => !isSeatUpholsteryOrder(o))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  for (const order of motoOrders) {
    const rawPlate = order.motorcycle?.plate || '';
    if (!isRealMotorcyclePlate(rawPlate)) continue;
    const normPlate = normalizeMotorcyclePlate(rawPlate);

    let record = byPlate.get(normPlate);
    if (!record) {
      const owner = order.customerId ? customerById.get(order.customerId) : undefined;
      record = {
        key: normPlate,
        motorcycleId: order.motorcycleId,
        isExplicitlySaved: false,
        plate: rawPlate.trim().toUpperCase(),
        normPlate,
        brand:
          order.motorcycle?.brand && order.motorcycle.brand !== 'Atención Rápida'
            ? order.motorcycle.brand
            : '',
        model:
          order.motorcycle?.model && order.motorcycle.model !== 'Atención Rápida'
            ? order.motorcycle.model
            : '',
        year: order.motorcycle?.year && order.motorcycle.year > 1950 ? order.motorcycle.year : undefined,
        color: order.motorcycle?.color || '',
        mileage: Number(order.motorcycle?.mileage) || 0,
        serialChassis: order.motorcycle?.serialChassis,
        serialEngine: order.motorcycle?.serialEngine,
        notes: undefined,
        customerId: owner?.id || order.customerId || '',
        customerName: owner?.name || order.customerName || 'Sin cliente',
        customerPhone: owner?.phone || order.customerPhone || '',
        customerDocument: owner?.documentId || order.customerDocument,
        orders: [],
        totalVisits: 0,
        totalSpentUSD: 0,
        lastVisitDate: order.createdAt,
        updatedAt: order.updatedAt || order.createdAt || '',
      };
      byPlate.set(normPlate, record);
    } else {
      // Fill any missing metadata from historical orders
      if (!record.brand && order.motorcycle?.brand && order.motorcycle.brand !== 'Atención Rápida') {
        record.brand = order.motorcycle.brand;
      }
      if (!record.model && order.motorcycle?.model && order.motorcycle.model !== 'Atención Rápida') {
        record.model = order.motorcycle.model;
      }
      if (!record.color && order.motorcycle?.color) {
        record.color = order.motorcycle.color;
      }
      if (!record.year && order.motorcycle?.year && order.motorcycle.year > 1950) {
        record.year = order.motorcycle.year;
      }
      if ((Number(order.motorcycle?.mileage) || 0) > record.mileage) {
        record.mileage = Number(order.motorcycle.mileage);
      }
    }

    record.orders.push(order);
    record.totalVisits = record.orders.length;
    record.totalSpentUSD = Math.round((record.totalSpentUSD + (Number(order.totalCost) || 0)) * 100) / 100;
    if (!record.lastVisitDate || (order.createdAt && order.createdAt > record.lastVisitDate)) {
      record.lastVisitDate = order.createdAt;
    }
    if (order.updatedAt && order.updatedAt > record.updatedAt) {
      record.updatedAt = order.updatedAt;
    }
  }

  return Array.from(byPlate.values()).sort((a, b) => {
    const dateA = a.lastVisitDate || a.updatedAt || '';
    const dateB = b.lastVisitDate || b.updatedAt || '';
    return dateB.localeCompare(dateA);
  });
}

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  CREADA: { label: 'En Espera', className: 'bg-amber-100 text-amber-900 border-amber-200' },
  EN_PROCESO: { label: 'En Proceso', className: 'bg-blue-100 text-blue-900 border-blue-200' },
  CULMINADA: { label: 'Culminada', className: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  ENTREGADA: { label: 'Entregada', className: 'bg-slate-200 text-slate-900 border-slate-300' },
};

interface MotorcycleHistoryModalProps {
  record: UnifiedMotorcycleRecord | null;
  settings: BusinessSettings;
  products: Product[];
  onClose: () => void;
  onCreateOrderForMoto: (record: UnifiedMotorcycleRecord) => void;
  onEditMoto?: (record: UnifiedMotorcycleRecord) => void;
  onEditOrder?: (order: ServiceOrder) => void;
}

export const MotorcycleHistoryModal: React.FC<MotorcycleHistoryModalProps> = ({
  record,
  settings,
  products,
  onClose,
  onCreateOrderForMoto,
  onEditMoto,
  onEditOrder,
}) => {
  if (!record) return null;

  const rate = settings.bcvRate || 1;
  const motoTitle =
    [record.brand, record.model].filter(Boolean).join(' ') || 'Motocicleta';

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-extrabold text-sm bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-md tracking-wider">
                {record.plate}
              </span>
              <h3 className="font-bold text-base sm:text-lg truncate">
                {motoTitle}
                {record.year ? ` (${record.year})` : ''}
              </h3>
              {record.color && (
                <span className="text-[11px] font-semibold bg-slate-800 text-slate-200 px-2 py-0.5 rounded">
                  Color: {record.color}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold text-white">
                <User className="w-3.5 h-3.5 text-amber-400" />
                {record.customerName}
              </span>
              {record.customerPhone && record.customerPhone !== 'N/A' && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3 h-3 text-slate-400" />
                  {record.customerPhone}
                </span>
              )}
              {record.customerDocument && (
                <span className="font-mono text-slate-300">CI/RIF: {record.customerDocument}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip & Specs */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Trabajos Realizados</p>
              <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                {record.totalVisits}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Último Kilometraje</p>
              <p className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                {record.mileage > 0 ? `${record.mileage.toLocaleString()} km` : '—'}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Total Invertido</p>
              <p className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
                {formatUSD(record.totalSpentUSD)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Última Visita</p>
              <p className="text-xs font-bold text-slate-800 mt-1.5">
                {record.lastVisitDate
                  ? new Date(record.lastVisitDate).toLocaleDateString('es-VE', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Sin visitas aún'}
              </p>
            </div>
          </div>

          {(record.serialChassis || record.serialEngine || record.notes) && (
            <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              {record.serialChassis && (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Hash className="w-3.5 h-3.5 text-slate-400" />
                  <strong>Serial Chasis:</strong>{' '}
                  <code className="font-mono font-bold text-slate-900">{record.serialChassis}</code>
                </span>
              )}
              {record.serialEngine && (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Hash className="w-3.5 h-3.5 text-slate-400" />
                  <strong>Serial Motor:</strong>{' '}
                  <code className="font-mono font-bold text-slate-900">{record.serialEngine}</code>
                </span>
              )}
              {record.notes && (
                <span className="inline-flex items-center gap-1 text-slate-700 w-full pt-1 border-t border-slate-100">
                  <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <strong>Notas de la moto:</strong> <span>{record.notes}</span>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <History className="w-4 h-4 text-amber-600" />
              Historial Cronológico de Trabajos ({record.orders.length})
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {onEditMoto && (
                <button
                  type="button"
                  onClick={() => onEditMoto(record)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar Ficha de Moto</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateOrderForMoto(record);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-xs cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva Orden para esta Moto</span>
              </button>
            </div>
          </div>
        </div>

        {/* Orders Timeline */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {record.orders.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-slate-500">
              <Wrench className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Esta motocicleta aún no tiene trabajos registrados
              </p>
              <p className="text-xs text-slate-400">
                Cuando ingreses una orden de taller para la placa {record.plate}, aparecerá automáticamente aquí.
              </p>
            </div>
          ) : (
            record.orders.map((order) => {
              const orderRate = order.bcvRate || rate;
              const totalBs = order.totalCostBs || order.totalCost * orderRate;
              const paySummary = getServiceOrderPaymentSummary(order, orderRate);
              const badge = STATUS_BADGE_MAP[order.status] || {
                label: order.status,
                className: 'bg-slate-100 text-slate-700 border-slate-200',
              };

              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-xs text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                          {order.orderNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {new Date(order.createdAt).toLocaleDateString('es-VE', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                        {order.isQuickOrder && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                            <Zap className="w-3 h-3" />
                            Rápida (Fuera)
                          </span>
                        )}
                        {order.isWarranty && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                            <ShieldCheck className="w-3 h-3" />
                            Garantía
                            {order.warrantyOriginalOrderNumber
                              ? ` · ${order.warrantyOriginalOrderNumber}`
                              : ''}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {paySummary.paymentStatus === 'PAGADO' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Pagado
                          </span>
                        ) : paySummary.paymentStatus === 'ABONO' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                            <Wallet className="w-3 h-3" />
                            Abonado {formatUSD(paySummary.paidUSD)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            Pendiente
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span>
                          Servicio: <strong className="text-slate-800">{order.serviceType}</strong>
                        </span>
                        {order.motorcycle?.mileage > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Gauge className="w-3 h-3 text-slate-400" />
                            {order.motorcycle.mileage.toLocaleString()} km
                          </span>
                        )}
                        {order.assignedTechnician && (
                          <span>
                            Técnico: <strong className="text-slate-700">{order.assignedTechnician}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-mono font-extrabold text-sm text-slate-900 tabular-nums">
                        {formatUSD(order.totalCost)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatBs(totalBs)}
                      </div>
                    </div>
                  </div>

                  {/* Issue & Diagnosis */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="text-[10px] font-bold uppercase text-slate-500 mb-0.5">
                        Trabajo / Motivo Reportado
                      </p>
                      <p className="text-slate-800 whitespace-pre-line">{order.reportedIssue || '—'}</p>
                    </div>
                    {order.diagnosis && (
                      <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-100">
                        <p className="text-[10px] font-bold uppercase text-amber-800 mb-0.5">
                          Diagnóstico / Trabajo Realizado
                        </p>
                        <p className="text-slate-800 whitespace-pre-line">{order.diagnosis}</p>
                      </div>
                    )}
                  </div>

                  {/* Parts & Services Breakdown */}
                  {((order.partsUsed && order.partsUsed.length > 0) ||
                    (order.servicesList && order.servicesList.length > 0)) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                      {order.partsUsed && order.partsUsed.length > 0 && (
                        <div className="rounded-lg border border-slate-100 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-slate-500">
                            Repuestos Utilizados ({order.partsUsed.length})
                          </p>
                          {order.partsUsed.map((part, idx) => (
                            <div
                              key={`${part.productId || idx}-${idx}`}
                              className="flex items-center justify-between gap-2 text-slate-700"
                            >
                              <span className="truncate">
                                <strong className="font-mono">{part.quantity}x</strong> {part.name}
                              </span>
                              <span className="font-mono font-semibold shrink-0">
                                {formatUSD(part.total)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {order.servicesList && order.servicesList.length > 0 && (
                        <div className="rounded-lg border border-slate-100 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold uppercase text-slate-500">
                            Mano de Obra / Servicios ({order.servicesList.length})
                          </p>
                          {order.servicesList.map((srv, idx) => (
                            <div
                              key={srv.id || idx}
                              className="flex items-center justify-between gap-2 text-slate-700"
                            >
                              <span className="truncate">
                                {srv.name}
                                {srv.isExternal
                                  ? ` [Externo${srv.externalProvider ? ` · ${srv.externalProvider}` : ''}${srv.externalPaymentReceiverName ? ` · Recibió: ${srv.externalPaymentReceiverName}` : ''}]`
                                  : srv.technician
                                    ? ` (${srv.technician})`
                                    : ''}
                              </span>
                              <span className="font-mono font-semibold shrink-0">
                                {formatUSD(srv.cost)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Footer Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {onEditOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditOrder(order);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-800 text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Editar Orden</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        downloadServiceOrderPDF(order, settings, products).catch((err) =>
                          console.warn('Error descargando factura PDF:', err)
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      <FileDown className="w-3 h-3 text-amber-400" />
                      <span>Factura PDF</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

interface WorkshopMotorcyclesPanelProps {
  customers: Customer[];
  serviceOrders: ServiceOrder[];
  settings: BusinessSettings;
  products: Product[];
  onAddCustomer: (customerData: Omit<Customer, 'id' | 'createdAt'>) => Customer;
  onUpsertMotorcycle: (
    customerId: string,
    motoData: Omit<CustomerMotorcycle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => CustomerMotorcycle | null;
  onDeleteMotorcycle: (customerId: string, motorcycleId: string) => void;
  onOpenHistory: (record: UnifiedMotorcycleRecord) => void;
  onCreateOrderForMoto: (record: UnifiedMotorcycleRecord) => void;
  editingRecordExternal?: UnifiedMotorcycleRecord | null;
  onClearExternalEdit?: () => void;
}

export const WorkshopMotorcyclesPanel: React.FC<WorkshopMotorcyclesPanelProps> = ({
  customers,
  serviceOrders,
  onAddCustomer,
  onUpsertMotorcycle,
  onDeleteMotorcycle,
  onOpenHistory,
  onCreateOrderForMoto,
  editingRecordExternal,
  onClearExternalEdit,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<UnifiedMotorcycleRecord | null>(null);
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustDoc, setNewCustDoc] = useState('');
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [color, setColor] = useState('');
  const [mileage, setMileage] = useState<string>('');
  const [serialChassis, setSerialChassis] = useState('');
  const [serialEngine, setSerialEngine] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const unifiedRecords = useMemo(
    () => buildUnifiedMotorcycleRecords(customers, serviceOrders),
    [customers, serviceOrders]
  );

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return unifiedRecords;
    const qAlnum = normalizeMotorcyclePlate(q);
    return unifiedRecords.filter((rec) => {
      return (
        rec.plate.toLowerCase().includes(q) ||
        (qAlnum && rec.normPlate.includes(qAlnum)) ||
        rec.brand.toLowerCase().includes(q) ||
        rec.model.toLowerCase().includes(q) ||
        rec.color.toLowerCase().includes(q) ||
        rec.customerName.toLowerCase().includes(q) ||
        rec.customerPhone.toLowerCase().includes(q) ||
        (rec.customerDocument || '').toLowerCase().includes(q) ||
        (rec.serialChassis || '').toLowerCase().includes(q) ||
        (rec.serialEngine || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedRecords, searchTerm]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 40);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.documentId || '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [customers, customerSearch]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setCustomerMode(customers.length > 0 ? 'existing' : 'new');
    setCustomerSearch('');
    setSelectedCustomerId('');
    setNewCustName('');
    setNewCustPhone('');
    setNewCustDoc('');
    setPlate('');
    setBrand('');
    setModel('');
    setYear(String(new Date().getFullYear()));
    setColor('');
    setMileage('');
    setSerialChassis('');
    setSerialEngine('');
    setNotes('');
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const openEditModal = (rec: UnifiedMotorcycleRecord) => {
    setEditingRecord(rec);
    const hasOwner = Boolean(rec.customerId && customers.some((c) => c.id === rec.customerId));
    setCustomerMode(hasOwner ? 'existing' : 'new');
    setSelectedCustomerId(hasOwner ? rec.customerId : '');
    setCustomerSearch('');
    setNewCustName(hasOwner ? '' : rec.customerName || '');
    setNewCustPhone(hasOwner ? '' : rec.customerPhone || '');
    setNewCustDoc(hasOwner ? '' : rec.customerDocument || '');
    setPlate(rec.plate);
    setBrand(rec.brand);
    setModel(rec.model);
    setYear(rec.year ? String(rec.year) : '');
    setColor(rec.color);
    setMileage(rec.mileage > 0 ? String(rec.mileage) : '');
    setSerialChassis(rec.serialChassis || '');
    setSerialEngine(rec.serialEngine || '');
    setNotes(rec.notes || '');
    setFormError(null);
    setIsFormModalOpen(true);
  };

  // Sync external edit trigger (e.g. from History Modal)
  React.useEffect(() => {
    if (editingRecordExternal) {
      openEditModal(editingRecordExternal);
      onClearExternalEdit?.();
    }
  }, [editingRecordExternal]);

  const handleSaveMotorcycle = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanPlate = plate.trim().toUpperCase();
    if (!isRealMotorcyclePlate(cleanPlate)) {
      setFormError('Ingresa una placa válida (al menos 3 caracteres alfanuméricos, ej. AE8C90G).');
      return;
    }
    if (!brand.trim() || !model.trim()) {
      setFormError('Por favor ingresa la marca y el modelo de la motocicleta.');
      return;
    }

    let ownerId = selectedCustomerId;
    if (customerMode === 'new') {
      if (!newCustName.trim()) {
        setFormError('Ingresa el nombre del cliente propietario de la motocicleta.');
        return;
      }
      const created = onAddCustomer({
        name: newCustName.trim(),
        phone: newCustPhone.trim() || 'N/A',
        documentId: newCustDoc.trim().toUpperCase() || undefined,
      });
      ownerId = created.id;
    } else if (!ownerId) {
      setFormError('Selecciona un cliente existente o cambia a «Nuevo Cliente».');
      return;
    }

    const parsedYear = parseInt(year, 10);
    const parsedMileage = parseInt(mileage, 10);

    const saved = onUpsertMotorcycle(ownerId, {
      id: editingRecord?.motorcycleId,
      plate: cleanPlate,
      brand: brand.trim(),
      model: model.trim(),
      year: !Number.isNaN(parsedYear) && parsedYear > 1950 ? parsedYear : undefined,
      color: color.trim(),
      mileage: !Number.isNaN(parsedMileage) && parsedMileage >= 0 ? parsedMileage : undefined,
      serialChassis: serialChassis.trim().toUpperCase() || undefined,
      serialEngine: serialEngine.trim().toUpperCase() || undefined,
      notes: notes.trim() || undefined,
    });

    if (!saved) {
      setFormError('No se pudo guardar la motocicleta. Verifica el cliente y la placa.');
      return;
    }

    setIsFormModalOpen(false);
    setToast(
      editingRecord
        ? `Motocicleta ${cleanPlate} actualizada y guardada correctamente.`
        : `Motocicleta ${cleanPlate} (${brand.trim()} ${model.trim()}) registrada con su cliente.`
    );
    setTimeout(() => setToast(null), 4000);
  };

  const totalVisitsAll = useMemo(
    () => unifiedRecords.reduce((sum, r) => sum + r.totalVisits, 0),
    [unifiedRecords]
  );

  return (
    <div className="space-y-4">
      {toast && (
        <div className="bg-emerald-500 text-slate-950 font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 hover:bg-emerald-600/20 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Register Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar motocicleta por placa, marca, modelo, cliente, teléfono, cédula o serial..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>Registrar Motocicleta</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Motocicletas en registro:{' '}
              <strong className="text-slate-900 font-mono">{unifiedRecords.length}</strong>
            </span>
            <span>
              Trabajos históricos acumulados:{' '}
              <strong className="text-slate-900 font-mono">{totalVisitsAll}</strong>
            </span>
          </div>
          <span className="text-slate-400">
            Cada orden de taller guarda y actualiza automáticamente la ficha de la moto.
          </span>
        </div>
      </div>

      {/* Motorcycles List */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
          <Bike className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-700">
              {unifiedRecords.length === 0
                ? 'Aún no hay motocicletas registradas'
                : 'No se encontraron motocicletas con esa búsqueda'}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Registra una motocicleta con su propietario o ingresa una orden de taller para empezar a construir su historial de mantenimiento.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Primera Motocicleta</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRecords.map((rec) => {
            const title = [rec.brand, rec.model].filter(Boolean).join(' ') || 'Motocicleta';
            const lastOrder = rec.orders[0];

            return (
              <div
                key={rec.key}
                className="bg-white rounded-xl border border-slate-200 hover:border-amber-300 p-4 shadow-2xs transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  {/* Top Row: Plate + Bike + Visits */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                        <Bike className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-extrabold text-xs bg-slate-900 text-white px-2 py-0.5 rounded">
                            {rec.plate}
                          </span>
                          <span className="font-bold text-sm text-slate-900 truncate">
                            {title}
                            {rec.year ? ` (${rec.year})` : ''}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          {rec.color && <span>Color: <strong className="text-slate-700">{rec.color}</strong></span>}
                          {rec.mileage > 0 && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Gauge className="w-3 h-3 text-slate-400" />
                              {rec.mileage.toLocaleString()} km
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                        <History className="w-3 h-3" />
                        {rec.totalVisits} {rec.totalVisits === 1 ? 'trabajo' : 'trabajos'}
                      </span>
                      {rec.totalSpentUSD > 0 && (
                        <div className="text-[11px] font-mono font-bold text-emerald-700 mt-0.5">
                          {formatUSD(rec.totalSpentUSD)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Owner Info */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      {rec.customerName}
                    </span>
                    {rec.customerPhone && rec.customerPhone !== 'N/A' && (
                      <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {rec.customerPhone}
                      </span>
                    )}
                    {rec.customerDocument && (
                      <span className="font-mono text-slate-500 text-[11px]">
                        CI/RIF: {rec.customerDocument}
                      </span>
                    )}
                  </div>

                  {/* Serials / Last Work Preview */}
                  {(rec.serialChassis || rec.serialEngine) && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
                      {rec.serialChassis && <span>Chasis: <strong className="text-slate-700">{rec.serialChassis}</strong></span>}
                      {rec.serialEngine && <span>Motor: <strong className="text-slate-700">{rec.serialEngine}</strong></span>}
                    </div>
                  )}

                  {lastOrder ? (
                    <div className="text-[11px] text-slate-600 bg-amber-50/40 border border-amber-100 rounded-lg px-3 py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-amber-900 font-bold">
                        <span>Último trabajo ({lastOrder.orderNumber})</span>
                        <span>
                          {new Date(lastOrder.createdAt).toLocaleDateString('es-VE', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      <p className="truncate text-slate-700">
                        <strong>{lastOrder.serviceType}:</strong> {lastOrder.reportedIssue}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic px-1">
                      Sin órdenes de servicio registradas todavía.
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenHistory(rec)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      <History className="w-3.5 h-3.5 text-amber-400" />
                      <span>Ver Historial ({rec.totalVisits})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateOrderForMoto(rec)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Nueva Orden</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(rec)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer transition-colors"
                      title="Editar ficha de la motocicleta"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    {rec.isExplicitlySaved && rec.motorcycleId && rec.customerId && (
                      confirmDeleteKey === rec.key ? (
                        <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-lg">
                          <span className="text-[10px] font-bold text-rose-700">¿Quitar?</span>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMotorcycle(rec.customerId, rec.motorcycleId!);
                              setConfirmDeleteKey(null);
                            }}
                            className="px-1.5 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="p-0.5 text-slate-500 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(rec.key)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                          title="Quitar del directorio de motos (no elimina las órdenes históricas)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Register / Edit Motorcycle Modal */}
      {isFormModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setIsFormModalOpen(false)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bike className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-sm">
                    {editingRecord
                      ? `Editar Motocicleta · ${editingRecord.plate}`
                      : 'Registrar Nueva Motocicleta'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMotorcycle} className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
                {formError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Customer Assignment */}
                <div className="space-y-2.5 pb-3 border-b border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-amber-600" />
                      <span>Propietario (Cliente) *</span>
                    </span>
                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setCustomerMode('existing')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          customerMode === 'existing'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Cliente Existente
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomerMode('new')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer flex items-center gap-1 ${
                          customerMode === 'new'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <UserPlus className="w-3 h-3" />
                        Nuevo Cliente
                      </button>
                    </div>
                  </div>

                  {customerMode === 'existing' ? (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={customerSearch}
                          onChange={(e) => setCustomerSearch(e.target.value)}
                          placeholder="Filtrar cliente por nombre, teléfono o cédula..."
                          className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                        />
                      </div>
                      <select
                        value={selectedCustomerId}
                        onChange={(e) => setSelectedCustomerId(e.target.value)}
                        className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900"
                      >
                        <option value="">-- Selecciona un cliente --</option>
                        {filteredCustomers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.phone && c.phone !== 'N/A' ? ` · ${c.phone}` : ''}
                            {c.documentId ? ` · ${c.documentId}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Nombre *</label>
                        <input
                          type="text"
                          value={newCustName}
                          onChange={(e) => setNewCustName(e.target.value)}
                          placeholder="Ej. Carlos Pérez"
                          className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">WhatsApp / Tel.</label>
                        <input
                          type="text"
                          value={newCustPhone}
                          onChange={(e) => setNewCustPhone(e.target.value)}
                          placeholder="0414-1234567"
                          className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Cédula / RIF</label>
                        <input
                          type="text"
                          value={newCustDoc}
                          onChange={(e) => setNewCustDoc(e.target.value.toUpperCase())}
                          placeholder="V-25123456"
                          className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Motorcycle Fields */}
                <div className="space-y-3">
                  <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-amber-600" />
                    <span>Datos de la Motocicleta</span>
                  </span>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Placa *</label>
                      <input
                        type="text"
                        required
                        value={plate}
                        onChange={(e) => setPlate(e.target.value.toUpperCase())}
                        placeholder="AE8C90G"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-slate-50 font-mono font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Marca *</label>
                      <input
                        type="text"
                        required
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        placeholder="Bera, Empire..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Modelo *</label>
                      <input
                        type="text"
                        required
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        placeholder="SBR 150, Horse..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Año</label>
                      <input
                        type="number"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        placeholder="2024"
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Color</label>
                      <input
                        type="text"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        placeholder="Ej. Negro / Rojo"
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Kilometraje Actual</label>
                      <input
                        type="number"
                        value={mileage}
                        onChange={(e) => setMileage(e.target.value)}
                        placeholder="Ej. 14500"
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Serial de Chasis (Opcional)
                      </label>
                      <input
                        type="text"
                        value={serialChassis}
                        onChange={(e) => setSerialChassis(e.target.value.toUpperCase())}
                        placeholder="Ej. 8X8SBR150..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Serial de Motor (Opcional)
                      </label>
                      <input
                        type="text"
                        value={serialEngine}
                        onChange={(e) => setSerialEngine(e.target.value.toUpperCase())}
                        placeholder="Ej. 162FMJ..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Observaciones Técnicas Permanentes (Opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej. Usa aceite 20W-50 mineral, cadena reforzada 428H, batería gel 12V 7Ah..."
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsFormModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-xs cursor-pointer"
                  >
                    {editingRecord ? 'Guardar Cambios' : 'Guardar Motocicleta'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
