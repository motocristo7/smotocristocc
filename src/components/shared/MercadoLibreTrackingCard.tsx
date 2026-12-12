import React, { useEffect, useMemo, useState } from 'react';
import {
  Sale,
  BusinessSettings,
  MercadoLibreDeliveryStatus,
  MercadoLibreDeliveryType,
  MercadoLibreShippingCourier,
  getMercadoLibreDeliveryStatusMeta,
  resolveShippingAgencyPortalUrl,
} from '../../types';
import {
  formatUSD,
  formatBs,
  buildMercadoLibreTrackingUrl,
  buildWhatsAppSendUrl,
} from '../../utils/whatsapp';
import { copyTextToClipboard } from '../../utils/productLinks';
import {
  Package,
  Truck,
  Building2,
  Clock,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  MessageSquare,
  FileDown,
  Eye,
  Link2,
  Save,
  PackageCheck,
} from 'lucide-react';

function formatShortDateVE(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getCourierBadgeClass(courier?: string): string {
  const norm = (courier || '').trim().toUpperCase();
  if (norm === 'ZOOM') return 'bg-blue-900 text-amber-300 border-blue-950';
  if (norm === 'MRW') return 'bg-slate-900 text-rose-400 border-slate-950';
  if (norm === 'TEALCA') return 'bg-sky-900 text-cyan-300 border-sky-950';
  if (norm === 'DOMESA') return 'bg-emerald-900 text-lime-300 border-emerald-950';
  return 'bg-slate-800 text-white border-slate-900';
}

interface MercadoLibreTrackingCardProps {
  sale: Sale;
  settings: BusinessSettings;
  compact?: boolean;
  onViewInvoice?: (sale: Sale) => void;
  onDownloadPdf?: (sale: Sale) => void;
}

export const MercadoLibreTrackingCard: React.FC<MercadoLibreTrackingCardProps> = ({
  sale,
  settings,
  compact = false,
  onViewInvoice,
  onDownloadPdf,
}) => {
  const [copiedGuide, setCopiedGuide] = useState(false);

  const meta = getMercadoLibreDeliveryStatusMeta(sale);
  const courier = sale.mercadolibreShippingCourier || 'Agencia';
  const guideNumber = (sale.mercadolibreTrackingNumber || '').trim();
  const rate = sale.bcvRate || settings.bcvRate;
  const totalBs = sale.totalBs || sale.total * rate;

  const agencyPortalUrl = useMemo(
    () =>
      resolveShippingAgencyPortalUrl(
        sale.mercadolibreShippingCourier || 'ZOOM',
        undefined,
        settings.shippingAgencyLinks
      ),
    [sale.mercadolibreShippingCourier, settings.shippingAgencyLinks]
  );

  const handleCopyGuide = async () => {
    if (!guideNumber) return;
    const ok = await copyTextToClipboard(guideNumber);
    if (ok) {
      setCopiedGuide(true);
      setTimeout(() => setCopiedGuide(false), 2400);
    }
  };

  const whatsappInquiryUrl = settings.whatsapp
    ? buildWhatsAppSendUrl(
        settings.whatsapp,
        `Hola ${settings.commercialName || settings.name}, consulto por mi compra de MercadoLibre #${sale.invoiceNumber}${
          guideNumber ? ` (Guía ${courier}: ${guideNumber})` : ''
        }.`
      )
    : null;

  const steps = meta.isPickup
    ? [
        {
          order: 1,
          label: 'Compra confirmada',
          done: true,
          current: false,
          date: formatShortDateVE(sale.createdAt),
        },
        {
          order: 2,
          label: 'En espera de retiro en tienda',
          done: meta.isDelivered,
          current: !meta.isDelivered,
          date: !meta.isDelivered
            ? formatShortDateVE(sale.mercadolibreDeliveryStatusUpdatedAt || sale.createdAt)
            : '',
        },
        {
          order: 3,
          label: 'Entregado al cliente',
          done: meta.isDelivered,
          current: meta.isDelivered,
          date: meta.isDelivered
            ? formatShortDateVE(sale.mercadolibreDeliveredAt || sale.mercadolibreDeliveryStatusUpdatedAt)
            : '',
        },
      ]
    : [
        {
          order: 1,
          label: 'Compra confirmada',
          done: true,
          current: false,
          date: formatShortDateVE(sale.createdAt),
        },
        {
          order: 2,
          label: 'En espera por entregar en agencia',
          done: meta.isDelivered,
          current: !meta.isDelivered,
          date: !meta.isDelivered
            ? formatShortDateVE(sale.mercadolibreDeliveryStatusUpdatedAt || sale.createdAt)
            : '',
        },
        {
          order: 3,
          label: `Entregado en agencia (${courier})`,
          done: meta.isDelivered,
          current: meta.isDelivered,
          date: meta.isDelivered
            ? formatShortDateVE(sale.mercadolibreDeliveredAt || sale.mercadolibreDeliveryStatusUpdatedAt)
            : '',
        },
      ];

  return (
    <div className="bg-white rounded-2xl border border-yellow-300/90 overflow-hidden shadow-xs text-left">
      {/* Header */}
      {!compact && (
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFE600] text-slate-950 font-black text-[10px] uppercase tracking-wide">
                <Package className="w-3 h-3" />
                <span>MercadoLibre</span>
              </span>
              <span className="font-mono font-extrabold text-amber-300">{sale.invoiceNumber}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-300">
                {new Date(sale.createdAt).toLocaleDateString('es-VE', { dateStyle: 'long' })}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-bold font-display mt-1">
              Compra de {sale.customerName}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold border ${
                meta.isDelivered
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-amber-400 text-slate-950 border-amber-300'
              }`}
            >
              {meta.isDelivered ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{meta.shortLabel}</span>
            </span>

            <div className="text-right">
              <span className="font-mono font-extrabold text-sm text-white block leading-none">
                {formatUSD(sale.total)}
              </span>
              <span className="font-mono text-[10px] text-emerald-300 block mt-0.5">
                {formatBs(totalBs)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      <div className={compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'}>
        {/* Main Status Highlight Banner */}
        <div
          className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            meta.isDelivered
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                meta.isDelivered
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {meta.isDelivered ? (
                <PackageCheck className="w-5 h-5" />
              ) : meta.isPickup ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
            <div>
              <span
                className={`text-[10px] font-extrabold uppercase tracking-wider block ${
                  meta.isDelivered ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                Seguimiento de Compra MercadoLibre
              </span>
              <p className="text-sm sm:text-base font-extrabold leading-snug mt-0.5">
                {meta.headline}
              </p>
              <p className="text-xs opacity-85 mt-0.5 leading-relaxed">{meta.description}</p>
            </div>
          </div>

          {meta.isDelivered && (sale.mercadolibreDeliveredAt || sale.mercadolibreDeliveryStatusUpdatedAt) && (
            <div className="text-left sm:text-right shrink-0 bg-white/80 border border-emerald-200 rounded-lg px-3 py-1.5">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                {meta.isPickup ? 'Entregado el' : 'Consignado en agencia'}
              </span>
              <span className="font-mono text-xs font-extrabold text-emerald-950">
                {formatShortDateVE(
                  sale.mercadolibreDeliveredAt || sale.mercadolibreDeliveryStatusUpdatedAt
                )}
              </span>
            </div>
          )}
        </div>

        {/* 3-Step Progress Bar */}
        <div className="space-y-2">
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                meta.isDelivered
                  ? 'bg-gradient-to-r from-amber-500 via-emerald-500 to-emerald-600'
                  : 'bg-gradient-to-r from-amber-400 to-amber-500'
              }`}
              style={{ width: meta.isDelivered ? '100%' : '55%' }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {steps.map((step) => (
              <div
                key={step.order}
                className={`p-2.5 rounded-xl border text-xs transition-colors ${
                  step.current && meta.isDelivered
                    ? 'bg-emerald-600 border-emerald-700 text-white shadow-2xs'
                    : step.current
                    ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold'
                    : step.done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {step.done && !step.current ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : step.current && meta.isDelivered ? (
                    <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
                  ) : step.current ? (
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <Truck className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                  <span className="leading-tight">
                    {step.order}. {step.label}
                  </span>
                </div>
                {step.date && (
                  <span
                    className={`block text-[10px] font-mono mt-1 pl-5.5 ${
                      step.current && meta.isDelivered
                        ? 'text-emerald-100'
                        : step.current
                        ? 'text-amber-800'
                        : 'text-emerald-700'
                    }`}
                  >
                    {step.date}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Agency & Tracking Number Block (when ENVIO) */}
        {!meta.isPickup ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Empresa de Envío:
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-black tracking-wide ${getCourierBadgeClass(
                    courier
                  )}`}
                >
                  {courier.toUpperCase()}
                </span>
              </div>
              {guideNumber ? (
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Número de Guía
                  </span>
                  <span className="font-mono font-black text-base sm:text-lg text-slate-950 tracking-wider select-all break-all">
                    {guideNumber}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Número de guía pendiente por cargar · Aparecerá aquí apenas sea registrada.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {guideNumber && (
                <button
                  type="button"
                  onClick={handleCopyGuide}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    copiedGuide
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-amber-300'
                  }`}
                >
                  {copiedGuide ? (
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
              )}

              <a
                href={agencyPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Rastrear en {courier}</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2.5 text-xs text-slate-700">
            <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Retiro en Tienda Física:</strong> {settings.address} ({settings.city} -{' '}
              {settings.state})
            </span>
          </div>
        )}

        {/* Purchased Items & Actions (full card mode) */}
        {!compact && (
          <>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Productos de tu Compra
              </span>
              {sale.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2 text-slate-700">
                  <span>
                    <strong className="font-mono text-slate-900">{item.quantity}x</strong>{' '}
                    {item.name}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 shrink-0">
                    {formatUSD(item.total)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {onDownloadPdf && (
                <button
                  type="button"
                  onClick={() => onDownloadPdf(sale)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Descargar Factura PDF</span>
                </button>
              )}
              {onViewInvoice && (
                <button
                  type="button"
                  onClick={() => onViewInvoice(sale)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver Factura</span>
                </button>
              )}
              {whatsappInquiryUrl && (
                <a
                  href={whatsappInquiryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Consultar por WhatsApp</span>
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

interface MercadoLibreDeliveryManagerProps {
  sale: Sale;
  onUpdate: (updates: Partial<Sale>) => Sale | null;
  onNotifyWhatsApp: (updatedSale: Sale) => void;
}

export const MercadoLibreDeliveryManager: React.FC<MercadoLibreDeliveryManagerProps> = ({
  sale,
  onUpdate,
  onNotifyWhatsApp,
}) => {
  const [deliveryType, setDeliveryType] = useState<MercadoLibreDeliveryType>(
    sale.mercadolibreDeliveryType || 'ENVIO'
  );
  const [courier, setCourier] = useState<MercadoLibreShippingCourier>(
    sale.mercadolibreShippingCourier || 'Zoom'
  );
  const [trackingNumber, setTrackingNumber] = useState<string>(
    sale.mercadolibreTrackingNumber || ''
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDeliveryType(sale.mercadolibreDeliveryType || 'ENVIO');
    setCourier(sale.mercadolibreShippingCourier || 'Zoom');
    setTrackingNumber(sale.mercadolibreTrackingNumber || '');
  }, [
    sale.id,
    sale.mercadolibreDeliveryType,
    sale.mercadolibreShippingCourier,
    sale.mercadolibreTrackingNumber,
  ]);

  const meta = getMercadoLibreDeliveryStatusMeta({
    mercadolibreDeliveryType: deliveryType,
    mercadolibreShippingCourier: courier,
    mercadolibreDeliveryStatus: sale.mercadolibreDeliveryStatus,
  });

  const trackingUrl = buildMercadoLibreTrackingUrl({
    invoiceNumber: sale.invoiceNumber,
    mercadolibreTrackingNumber: trackingNumber || sale.mercadolibreTrackingNumber,
    customerPhone: sale.customerPhone,
  });

  const triggerSavedNotice = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const normalizeStatusForMode = (
    currentStatus: MercadoLibreDeliveryStatus | undefined,
    mode: MercadoLibreDeliveryType
  ): MercadoLibreDeliveryStatus => {
    const status = currentStatus || 'EN_ESPERA_AGENCIA';
    if (status === 'EN_ESPERA_AGENCIA') return 'EN_ESPERA_AGENCIA';
    return mode === 'RETIRO_TIENDA' ? 'ENTREGADO_CLIENTE' : 'ENTREGADO_AGENCIA';
  };

  const buildLogisticsPayload = (
    overrideStatus?: MercadoLibreDeliveryStatus
  ): Partial<Sale> => {
    const now = new Date().toISOString();
    const resolvedStatus =
      overrideStatus ?? normalizeStatusForMode(sale.mercadolibreDeliveryStatus, deliveryType);
    const isNowDelivered =
      resolvedStatus === 'ENTREGADO_AGENCIA' || resolvedStatus === 'ENTREGADO_CLIENTE';
    return {
      mercadolibreDeliveryType: deliveryType,
      mercadolibreShippingCourier: deliveryType === 'ENVIO' ? courier : undefined,
      mercadolibreTrackingNumber:
        deliveryType === 'ENVIO' && trackingNumber.trim() ? trackingNumber.trim() : undefined,
      mercadolibreDeliveryStatus: resolvedStatus,
      mercadolibreDeliveryStatusUpdatedAt: now,
      mercadolibreDeliveredAt: isNowDelivered ? sale.mercadolibreDeliveredAt || now : undefined,
    };
  };

  const handleStatusChange = (nextStatus: MercadoLibreDeliveryStatus) => {
    onUpdate(buildLogisticsPayload(nextStatus));
    triggerSavedNotice();
  };

  const handleSaveLogistics = (): Sale | null => {
    const updated = onUpdate(buildLogisticsPayload());
    triggerSavedNotice();
    return updated;
  };

  const handleCopyTrackingLink = async () => {
    const ok = await copyTextToClipboard(trackingUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    }
  };

  const isLegacyMissingLogistics = !sale.mercadolibreDeliveryType;

  const hasLogisticsChanges =
    isLegacyMissingLogistics ||
    deliveryType !== sale.mercadolibreDeliveryType ||
    (deliveryType === 'ENVIO' &&
      (courier !== (sale.mercadolibreShippingCourier || 'Zoom') ||
        trackingNumber.trim() !== (sale.mercadolibreTrackingNumber || '').trim()));

  const handleSendWhatsAppWithAutoSave = () => {
    if (hasLogisticsChanges) {
      const updated = handleSaveLogistics();
      if (updated) {
        onNotifyWhatsApp(updated);
        return;
      }
      onNotifyWhatsApp({
        ...sale,
        ...buildLogisticsPayload(),
      });
      return;
    }
    onNotifyWhatsApp(sale);
  };

  return (
    <div className="p-3.5 rounded-xl bg-yellow-50/90 border border-yellow-300 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-yellow-800 shrink-0" />
          <span className="text-xs font-extrabold text-yellow-950">
            Seguimiento de Envío / Entrega MercadoLibre
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold">
              <Check className="w-3 h-3" />
              <span>Actualizado</span>
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${
              meta.isDelivered
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-amber-200 text-amber-950 border-amber-400'
            }`}
          >
            {meta.shortLabel}
          </span>
        </div>
      </div>

      {isLegacyMissingLogistics && (
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-100/80 border border-amber-300 text-[11px] font-semibold text-amber-950">
          Esta venta de MercadoLibre aún no tiene envío/guía cargados. Selecciona la agencia, coloca la guía y pulsa <strong>Guardar</strong>.
        </div>
      )}

      {/* 1-Click Status Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleStatusChange('EN_ESPERA_AGENCIA')}
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
            !meta.isDelivered
              ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-xs font-extrabold'
              : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400 hover:bg-amber-50 font-semibold'
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <span className="block text-xs leading-tight">
              {deliveryType === 'RETIRO_TIENDA'
                ? 'En espera de retiro'
                : 'En espera por entregar en agencia'}
            </span>
            <span className="block text-[10px] opacity-80 font-normal">
              El cliente ve el envío pendiente por consignar
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            handleStatusChange(
              deliveryType === 'RETIRO_TIENDA' ? 'ENTREGADO_CLIENTE' : 'ENTREGADO_AGENCIA'
            )
          }
          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
            meta.isDelivered
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs font-extrabold'
              : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50 font-semibold'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <span className="block text-xs leading-tight">
              {deliveryType === 'RETIRO_TIENDA'
                ? 'Ya entregado al cliente'
                : `Ya entregado en agencia (${courier})`}
            </span>
            <span className="block text-[10px] opacity-85 font-normal">
              {sale.mercadolibreDeliveredAt && meta.isDelivered
                ? `Confirmado: ${formatShortDateVE(sale.mercadolibreDeliveredAt)}`
                : 'Marcar como entregado en agencia'}
            </span>
          </div>
        </button>
      </div>

      {/* Editable Delivery Mode + Courier + Tracking Guide */}
      <div className="bg-white/95 rounded-xl border border-yellow-200 p-2.5 space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setDeliveryType('ENVIO')}
            className={`py-1.5 px-2 text-[11px] font-bold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
              deliveryType === 'ENVIO'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Envío Nacional</span>
          </button>
          <button
            type="button"
            onClick={() => setDeliveryType('RETIRO_TIENDA')}
            className={`py-1.5 px-2 text-[11px] font-bold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
              deliveryType === 'RETIRO_TIENDA'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Retiro en Tienda</span>
          </button>
        </div>

        {deliveryType === 'ENVIO' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Agencia de Envío
              </label>
              <div className="grid grid-cols-4 gap-1">
                {(['Zoom', 'MRW', 'Tealca', 'Domesa'] as MercadoLibreShippingCourier[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCourier(c)}
                    className={`py-1.5 px-1 text-[10px] font-extrabold rounded-lg border cursor-pointer ${
                      courier === c
                        ? 'bg-yellow-500 text-slate-950 border-yellow-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-yellow-50'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Número de Guía ({courier})
              </label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveLogistics();
                  }
                }}
                placeholder="Ej: 04829173"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-yellow-500"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={handleSaveLogistics}
                className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  hasLogisticsChanges
                    ? 'bg-slate-900 hover:bg-slate-800 text-amber-300'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
            </div>
          </div>
        )}

        {deliveryType === 'RETIRO_TIENDA' && hasLogisticsChanges && (
          <button
            type="button"
            onClick={handleSaveLogistics}
            className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Guardar Modalidad Retiro en Tienda</span>
          </button>
        )}
      </div>

      {/* Share Tracking Link & Send WhatsApp Update */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleCopyTrackingLink}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
            copiedLink
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300'
          }`}
        >
          {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5 text-amber-600" />}
          <span>{copiedLink ? '¡Link de Seguimiento Copiado!' : 'Copiar Link de Seguimiento'}</span>
        </button>

        <button
          type="button"
          onClick={handleSendWhatsAppWithAutoSave}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Enviar Estatus al Cliente por WhatsApp</span>
        </button>
      </div>
    </div>
  );
};
