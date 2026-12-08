import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ServiceOrder,
  SEAT_COVER_CHANNEL_LABELS,
  ShippingAgencyLinkPreset,
  isSeatCoverOrder,
  deriveSeatCoverStage,
  sanitizeShippingTrackingUrl,
} from '../../types';
import {
  getDisplayImageUrl,
  isPdfAttachmentUrl,
  getGuidePdfPreviewUrl,
  getGuideDownloadOrViewUrl,
} from '../../utils/imageUrl';
import { sanitizePhone } from '../../utils/whatsapp';
import { copyTextToClipboard } from '../../utils/productLinks';
import { ShipmentTrackingCard } from '../shared/ShipmentTrackingModule';
import {
  Scissors,
  Search,
  CheckCircle2,
  Circle,
  Truck,
  Store,
  Globe,
  ShoppingBag,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  Eye,
  X,
  Phone,
  IdCard,
  Loader2,
  Sparkles,
  PackageCheck,
  MapPin,
  Copy,
  Check,
} from 'lucide-react';

function normalizeDocDigits(raw?: string | null): string {
  return (raw || '').replace(/\D/g, '');
}

function normalizeDocAlnum(raw?: string | null): string {
  return (raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function formatStageDate(iso?: string): string {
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

interface SeatCoverProgressCardProps {
  order: ServiceOrder;
  whatsappPhone?: string;
  businessName?: string;
  agencyPresets?: ShippingAgencyLinkPreset[];
}

export const SeatCoverProgressCard: React.FC<SeatCoverProgressCardProps> = ({
  order,
  whatsappPhone,
  businessName = 'Servimotos',
  agencyPresets,
}) => {
  const [showGuideLightbox, setShowGuideLightbox] = useState(false);
  const [copiedGuide, setCopiedGuide] = useState(false);

  const handleCopyGuide = async (guideNum: string) => {
    const ok = await copyTextToClipboard(guideNum);
    if (ok) {
      setCopiedGuide(true);
      setTimeout(() => setCopiedGuide(false), 2500);
    }
  };

  const cp = order.coverProduction || {
    purchaseChannel: 'MERCADOLIBRE' as const,
    deliveryMode: 'ENVIO' as const,
    stage: 'RECIBIDO' as const,
  };
  const stage = deriveSeatCoverStage(cp);
  const isShipping = cp.deliveryMode !== 'RETIRO_TIENDA';
  const isDeliveredFinal = isShipping
    ? Boolean(cp.isDeliveredToAgency)
    : Boolean(cp.isDeliveredToCustomer);

  const channelLabel =
    SEAT_COVER_CHANNEL_LABELS[cp.purchaseChannel || 'MERCADOLIBRE'] || 'Tienda';

  const statusHeadline =
    stage === 'ENTREGADO_AGENCIA'
      ? `Entregado en agencia de envíos (${cp.shippingAgency || 'Agencia'})`
      : stage === 'ENTREGADO_CLIENTE'
      ? 'Entregado al cliente'
      : stage === 'COSIDO'
      ? isShipping
        ? 'Cosido y listo para llevar a agencia de envíos'
        : 'Cosido y listo para retirar en tienda'
      : stage === 'CORTADO'
      ? 'Cortado · Pasando a costura'
      : 'Pedido recibido · En cola para corte';

  const completedStepsCount =
    1 + (cp.isCut ? 1 : 0) + (cp.isSewn ? 1 : 0) + (isDeliveredFinal ? 1 : 0);
  const progressPct = Math.round((completedStepsCount / 4) * 100);

  const whatsappInquiryUrl = whatsappPhone
    ? `https://api.whatsapp.com/send?phone=${sanitizePhone(whatsappPhone)}&text=${encodeURIComponent(
        `Hola ${businessName}, consulto por mi orden de Forro #${order.orderNumber} (${
          cp.coverModel || order.motorcycle?.model || 'Forro de asiento'
        }).`
      )}`
    : null;

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden text-left">
        {/* Card Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-mono font-extrabold text-amber-300">{order.orderNumber}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-300">
                {new Date(order.createdAt).toLocaleDateString('es-VE', { dateStyle: 'medium' })}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] ${
                  cp.purchaseChannel === 'MERCADOLIBRE'
                    ? 'bg-[#FFE600] text-slate-950'
                    : cp.purchaseChannel === 'TIENDA_ONLINE'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-700 text-amber-300'
                }`}
              >
                {cp.purchaseChannel === 'MERCADOLIBRE' && <ShoppingBag className="w-2.5 h-2.5" />}
                {cp.purchaseChannel === 'TIENDA_FISICA' && <Store className="w-2.5 h-2.5" />}
                {cp.purchaseChannel === 'TIENDA_ONLINE' && <Globe className="w-2.5 h-2.5" />}
                <span>Compra: {channelLabel}</span>
              </span>
            </div>

            <h4 className="text-base sm:text-lg font-extrabold font-display leading-snug">
              Forro: {cp.coverModel || order.motorcycle?.model || 'Forro de Asiento'}
              {(cp.quantity || 1) > 1 ? ` (x${cp.quantity})` : ''}
            </h4>
            <p className="text-xs text-purple-200">
              Cliente: <strong className="text-white">{order.customerName}</strong>
              {cp.coverColorMaterial ? ` · ${cp.coverColorMaterial}` : ''}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
            <span
              className={`px-3 py-1 rounded-lg text-xs font-extrabold border inline-flex items-center gap-1.5 ${
                isDeliveredFinal
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : cp.isSewn
                  ? 'bg-purple-500/30 text-purple-100 border-purple-400'
                  : cp.isCut
                  ? 'bg-sky-500/25 text-sky-100 border-sky-400'
                  : 'bg-amber-400/20 text-amber-200 border-amber-400/50'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>{statusHeadline}</span>
            </span>
            <span className="text-[11px] font-mono text-slate-300">
              Avance: {progressPct}%
            </span>
          </div>
        </div>

        {/* Visual 4-Step Progress Bar */}
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-600 via-sky-500 to-emerald-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {/* Step 1: Recibido */}
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
              <div className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>1. Recibido</span>
              </div>
              <span className="text-[10px] text-emerald-800 block mt-0.5 pl-5.5">
                {formatStageDate(order.createdAt)}
              </span>
            </div>

            {/* Step 2: Cortado */}
            <div
              className={`p-2.5 rounded-xl border ${
                cp.isCut
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                {cp.isCut ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span>2. Cortado</span>
              </div>
              <span className="text-[10px] block mt-0.5 pl-5.5">
                {cp.isCut
                  ? cp.cutAt
                    ? formatStageDate(cp.cutAt)
                    : 'Listo'
                  : 'En espera'}
              </span>
            </div>

            {/* Step 3: Cosido */}
            <div
              className={`p-2.5 rounded-xl border ${
                cp.isSewn
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                {cp.isSewn ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Sparkles className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span>3. Cosido</span>
              </div>
              <span className="text-[10px] block mt-0.5 pl-5.5">
                {cp.isSewn
                  ? cp.sewnAt
                    ? formatStageDate(cp.sewnAt)
                    : 'Listo'
                  : 'Pendiente'}
              </span>
            </div>

            {/* Step 4: Entregado en Agencia / Tienda */}
            <div
              className={`p-2.5 rounded-xl border ${
                isDeliveredFinal
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                {isDeliveredFinal ? (
                  <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
                ) : isShipping ? (
                  <Truck className="w-4 h-4 text-slate-300 shrink-0" />
                ) : (
                  <PackageCheck className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span className="leading-tight">
                  {isShipping ? '4. En Agencia' : '4. Entregado'}
                </span>
              </div>
              <span
                className={`text-[10px] block mt-0.5 pl-5.5 ${
                  isDeliveredFinal ? 'text-emerald-100' : ''
                }`}
              >
                {isDeliveredFinal
                  ? formatStageDate(
                      isShipping ? cp.deliveredToAgencyAt : cp.deliveredToCustomerAt
                    ) || 'Completado'
                  : isShipping
                  ? 'Por despachar'
                  : 'Por retirar'}
              </span>
            </div>
          </div>
        </div>

        {/* Shipping Info, 5-Step Tracking Progress Bar, Guide Photo & Tracking Link */}
        <div className="p-4 sm:p-5 space-y-3 text-xs">
          {isShipping ? (
            <div className="space-y-3">
              <ShipmentTrackingCard
                tracking={
                  cp.shipmentTracking || {
                    agency: cp.shippingAgency || 'ZOOM',
                    guideNumber: cp.shippingGuideNumber || '',
                    status: cp.isDeliveredToAgency ? 'DESPACHADO' : 'RECIBIDO_TALLER',
                    trackingUrl: cp.shippingTrackingUrl,
                    updatedAt: cp.deliveredToAgencyAt || order.updatedAt,
                  }
                }
                fallbackAgency={cp.shippingAgency || 'ZOOM'}
                fallbackGuideNumber={cp.shippingGuideNumber}
                fallbackTrackingUrl={cp.shippingTrackingUrl}
                agencyPresets={agencyPresets}
                destinationLabel={cp.shippingCityState}
                compact
              />

              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sky-950 inline-flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-sky-600" />
                      <span>Comprobante y Guía ({cp.shippingAgency || 'Agencia de Envíos'})</span>
                    </span>
                    {cp.shippingCityState && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {cp.shippingCityState}
                      </span>
                    )}
                  </div>
                </div>

              {/* Prominent Copyable Guide Number for Customer Tracking */}
              {cp.shippingGuideNumber && (
                <div className="rounded-xl bg-white border-2 border-emerald-400 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                      Número de Guía para Rastreo ({cp.shippingAgency || 'Agencia'})
                    </span>
                    <span className="font-mono font-black text-lg sm:text-xl text-slate-950 tracking-wider select-all break-all block mt-0.5">
                      {cp.shippingGuideNumber}
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      1. Copia este número · 2. Haz clic en <strong>Rastrear mi Envío</strong> y pégalo en la página de {cp.shippingAgency || 'la agencia'}.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyGuide(cp.shippingGuideNumber!)}
                    className={`px-4 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs ${
                      copiedGuide
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-amber-300'
                    }`}
                  >
                    {copiedGuide ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>¡Guía Copiada!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copiar Guía</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {cp.shippingGuidePhoto || cp.shippingTrackingUrl ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-sky-200/80">
                  {cp.shippingGuidePhoto && (() => {
                    const guideIsPdf = isPdfAttachmentUrl(cp.shippingGuidePhoto);
                    return (
                      <button
                        type="button"
                        onClick={() => setShowGuideLightbox(true)}
                        className={`group relative w-32 h-24 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer shadow-2xs ${
                          guideIsPdf
                            ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 flex flex-col items-center justify-center gap-1 text-rose-700'
                            : 'border-sky-300 bg-white'
                        }`}
                      >
                        {guideIsPdf ? (
                          <>
                            <FileText className="w-8 h-8 text-rose-600" />
                            <span className="text-[11px] font-extrabold uppercase tracking-wider">
                              Guía PDF
                            </span>
                            <span className="text-[9px] text-rose-600 font-semibold">
                              Clic para abrir
                            </span>
                          </>
                        ) : (
                          <>
                            <img
                              src={getDisplayImageUrl(cp.shippingGuidePhoto)}
                              alt={`Guía de envío ${order.orderNumber}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              referrerPolicy="no-referrer"
                            />
                            <span className="absolute inset-0 bg-slate-950/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-bold gap-0.5">
                              <Eye className="w-4 h-4" />
                              <span>Ampliar guía</span>
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })()}

                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    {cp.shippingGuidePhoto && (() => {
                      const guideIsPdf = isPdfAttachmentUrl(cp.shippingGuidePhoto);
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowGuideLightbox(true)}
                            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {guideIsPdf ? (
                              <FileText className="w-4 h-4 text-rose-600" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-sky-600" />
                            )}
                            <span>{guideIsPdf ? 'Ver Guía PDF' : 'Ver Foto de la Guía'}</span>
                          </button>
                          {guideIsPdf && (
                            <a
                              href={getGuideDownloadOrViewUrl(cp.shippingGuidePhoto)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shadow-2xs"
                            >
                              <ExternalLink className="w-4 h-4" />
                              <span>Descargar PDF</span>
                            </a>
                          )}
                        </>
                      );
                    })()}

                    {cp.shippingTrackingUrl && (
                      <a
                        href={sanitizeShippingTrackingUrl(cp.shippingTrackingUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Rastrear mi Envío</span>
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-sky-900 leading-relaxed">
                  {cp.isDeliveredToAgency
                    ? 'Tu forro ya fue entregado en la agencia. Pronto cargaremos la foto de tu guía y el enlace de rastreo.'
                    : 'Una vez que tu forro esté terminado y entregado en la agencia de envíos, aquí aparecerá la foto de tu guía y el botón directo para rastrearlo.'}
                </p>
              )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-center gap-2.5 text-amber-950">
              <Store className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Modalidad: Retiro en Tienda Física.</strong>{' '}
                {cp.isDeliveredToCustomer
                  ? 'Tu forro ya fue entregado.'
                  : cp.isSewn
                  ? '¡Tu forro ya está cosido y listo para retirar en nuestra tienda!'
                  : 'Te avisaremos apenas esté listo para retirar.'}
              </span>
            </div>
          )}

          {whatsappInquiryUrl && (
            <div className="flex justify-end">
              <a
                href={whatsappInquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>¿Dudas sobre tu forro? Escríbenos por WhatsApp</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox for Shipping Guide Photo / PDF */}
      {showGuideLightbox && cp.shippingGuidePhoto && (() => {
        const guideIsPdf = isPdfAttachmentUrl(cp.shippingGuidePhoto);
        return (
          <div
            className="fixed inset-0 bg-slate-950/85 backdrop-blur-xs z-[80] flex items-center justify-center p-4"
            onClick={() => setShowGuideLightbox(false)}
          >
            <div
              className={`bg-white rounded-2xl w-full overflow-hidden shadow-2xl border border-slate-200 ${
                guideIsPdf ? 'max-w-4xl' : 'max-w-3xl'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
                <span className="text-xs font-bold truncate">
                  {guideIsPdf ? 'Guía de Envío (PDF)' : 'Foto de Guía de Envío'} · {order.orderNumber}
                  {cp.shippingGuideNumber ? ` (Guía ${cp.shippingGuideNumber})` : ''}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={getGuideDownloadOrViewUrl(cp.shippingGuidePhoto)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{guideIsPdf ? 'Abrir / Descargar PDF' : 'Abrir original'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowGuideLightbox(false)}
                    className="p-1 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[82vh] overflow-auto">
                {guideIsPdf ? (
                  <iframe
                    src={getGuidePdfPreviewUrl(cp.shippingGuidePhoto)}
                    title={`Guía PDF ${order.orderNumber}`}
                    className="w-full h-[74vh] rounded-lg border border-slate-200 bg-white"
                  />
                ) : (
                  <img
                    src={getDisplayImageUrl(cp.shippingGuidePhoto)}
                    alt={`Guía ${order.orderNumber}`}
                    className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-sm"
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};

export const SeatCoverTrackerSection: React.FC = () => {
  const {
    serviceOrders,
    customers,
    settings,
    isWorkshopOrdersLoaded,
    ensureWorkshopLookupLoaded,
  } = useApp();

  const [docInput, setDocInput] = useState('');
  const [searchedDoc, setSearchedDoc] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = docInput.trim();
    if (!cleaned) return;
    ensureWorkshopLookupLoaded();
    setSearchedDoc(cleaned);
  };

  const matchingCoverOrders = useMemo(() => {
    const qDigits = normalizeDocDigits(searchedDoc);
    const qAlnum = normalizeDocAlnum(searchedDoc);
    if (qDigits.length < 5 && qAlnum.length < 5) return [];

    // Find any customer IDs matching this cédula so we catch orders linked by customerId too
    const matchedCustIds = new Set(
      customers
        .filter((c) => {
          const cDigits = normalizeDocDigits(c.documentId);
          const cAlnum = normalizeDocAlnum(c.documentId);
          return (
            (qDigits.length >= 5 && cDigits === qDigits) ||
            (qAlnum.length >= 5 && cAlnum === qAlnum)
          );
        })
        .map((c) => c.id)
    );

    return serviceOrders.filter((order) => {
      if (!isSeatCoverOrder(order)) return false;
      if (order.customerId && matchedCustIds.has(order.customerId)) return true;
      const oDigits = normalizeDocDigits(order.customerDocument);
      const oAlnum = normalizeDocAlnum(order.customerDocument);
      return (
        (qDigits.length >= 5 && oDigits === qDigits) ||
        (qAlnum.length >= 5 && oAlnum === qAlnum)
      );
    });
  }, [serviceOrders, customers, searchedDoc]);

  const isLoadingResults = Boolean(searchedDoc) && !isWorkshopOrdersLoaded;

  return (
    <section
      id="rastreo-forro"
      className="mt-12 bg-gradient-to-br from-purple-950 via-slate-900 to-slate-950 rounded-2xl border border-purple-800/60 p-6 sm:p-8 shadow-xl text-white"
    >
      <div className="max-w-3xl mx-auto text-center">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider mb-2">
          <Scissors className="w-4 h-4" />
          <span>Fabricación de Forros de Asiento · Seguimiento en Vivo</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold font-display leading-tight">
          Consulta el Progreso de tu Forro con tu Cédula
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-2">
          ¿Compraste un forro por <strong>MercadoLibre</strong>, nuestra <strong>Tienda Online</strong> o en <strong>Tienda Física</strong>? Ingresa tu cédula para ver si ya se cortó, si ya se cosió, la foto de tu guía de envío y el link de rastreo.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-5 flex flex-col sm:flex-row gap-2.5 max-w-xl mx-auto"
        >
          <div className="relative flex-1">
            <IdCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={docInput}
              onChange={(e) => setDocInput(e.target.value)}
              placeholder="Ingresa tu cédula (ej. V-19996141 o 19996141)"
              className="w-full pl-10 pr-4 py-3 text-sm rounded-xl border border-slate-700 bg-slate-800/90 text-white placeholder:text-slate-400 focus:bg-slate-800 focus:outline-hidden focus:border-amber-400 font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm rounded-xl shadow-xs transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>Ver Progreso</span>
          </button>
        </form>
      </div>

      {/* Results Area */}
      {searchedDoc && (
        <div className="mt-6 max-w-4xl mx-auto">
          {isLoadingResults ? (
            <div className="bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-xs text-slate-200 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span>Buscando tus pedidos de forro en tiempo real...</span>
            </div>
          ) : matchingCoverOrders.length === 0 ? (
            <div className="bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-xs text-slate-200 space-y-1.5">
              <p className="font-bold text-white text-sm">
                No encontramos órdenes de fabricación de forro para la cédula{' '}
                <span className="font-mono text-amber-300">{searchedDoc}</span>
              </p>
              <p className="text-slate-300 max-w-md mx-auto">
                Verifica que el número de cédula sea exactamente el mismo con el que realizaste tu compra, o consúltanos por WhatsApp para ayudarte.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-purple-200 px-1">
                <span>
                  Encontramos <strong className="text-white">{matchingCoverOrders.length}</strong>{' '}
                  {matchingCoverOrders.length === 1
                    ? 'pedido de forro'
                    : 'pedidos de forro'}{' '}
                  para la cédula <strong className="font-mono text-amber-300">{searchedDoc}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchedDoc('');
                    setDocInput('');
                  }}
                  className="text-slate-300 hover:text-white underline cursor-pointer"
                >
                  Limpiar consulta
                </button>
              </div>
              {matchingCoverOrders.map((order) => (
                <SeatCoverProgressCard
                  key={order.id}
                  order={order}
                  whatsappPhone={settings.whatsapp}
                  businessName={settings.commercialName}
                  agencyPresets={settings.shippingAgencyLinks}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
