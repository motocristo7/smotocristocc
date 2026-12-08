import React, { useEffect, useMemo, useState } from 'react';
import {
  ShipmentTrackingInfo,
  ShippingAgencyLinkPreset,
  ShippingTrackingStatus,
  SHIPPING_TRACKING_STEPS,
  PRIMARY_SHIPPING_AGENCIES,
  getShippingTrackingStepIndex,
  getShippingTrackingStatusLabel,
  resolveShippingAgencyPortalUrl,
} from '../../types';
import { copyTextToClipboard } from '../../utils/productLinks';
import {
  Truck,
  Package,
  MapPin,
  CheckCircle2,
  Check,
  Copy,
  ExternalLink,
  Save,
  Wrench,
  Send,
  Navigation,
  Building2,
  PackageCheck,
} from 'lucide-react';

function formatTrackingDate(iso?: string): string {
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

function getAgencyBadgeClasses(agency?: string): string {
  const norm = (agency || '').trim().toUpperCase();
  if (norm.includes('ZOOM')) {
    return 'bg-blue-900 text-amber-300 border-blue-950';
  }
  if (norm.includes('MRW')) {
    return 'bg-slate-900 text-rose-400 border-slate-950';
  }
  if (norm.includes('TEALCA')) {
    return 'bg-sky-900 text-cyan-300 border-sky-950';
  }
  return 'bg-slate-800 text-white border-slate-900';
}

function getStepIcon(status: ShippingTrackingStatus, className = 'w-3.5 h-3.5') {
  switch (status) {
    case 'RECIBIDO_TALLER':
      return <Wrench className={className} />;
    case 'DESPACHADO':
      return <Send className={className} />;
    case 'EN_TRANSITO':
      return <Truck className={className} />;
    case 'EN_AGENCIA_DESTINO':
      return <Building2 className={className} />;
    case 'ENTREGADO':
      return <PackageCheck className={className} />;
  }
}

interface ShipmentTrackingCardProps {
  tracking?: ShipmentTrackingInfo | null;
  fallbackAgency?: string;
  fallbackGuideNumber?: string;
  fallbackTrackingUrl?: string;
  agencyPresets?: ShippingAgencyLinkPreset[];
  destinationLabel?: string;
  compact?: boolean;
  title?: string;
}

export const ShipmentTrackingCard: React.FC<ShipmentTrackingCardProps> = ({
  tracking,
  fallbackAgency,
  fallbackGuideNumber,
  fallbackTrackingUrl,
  agencyPresets,
  destinationLabel,
  compact = false,
  title = 'Seguimiento de Envío',
}) => {
  const [copied, setCopied] = useState(false);

  const agency = (tracking?.agency || fallbackAgency || 'ZOOM').trim().toUpperCase();
  const guideNumber = (tracking?.guideNumber || fallbackGuideNumber || '').trim();
  const status: ShippingTrackingStatus = tracking?.status || 'RECIBIDO_TALLER';
  const currentIndex = getShippingTrackingStepIndex(status);
  const progressPct = Math.round(((currentIndex + 1) / SHIPPING_TRACKING_STEPS.length) * 100);
  const currentLabel = getShippingTrackingStatusLabel(status);

  const portalUrl = useMemo(
    () =>
      resolveShippingAgencyPortalUrl(
        agency,
        tracking?.trackingUrl || fallbackTrackingUrl,
        agencyPresets
      ),
    [agency, tracking?.trackingUrl, fallbackTrackingUrl, agencyPresets]
  );

  const handleCopyGuide = async () => {
    if (!guideNumber) return;
    const ok = await copyTextToClipboard(guideNumber);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <div
      className={`rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-slate-50/70 ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3.5'
      } text-left`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <Navigation className="w-4 h-4 text-sky-600" />
            <span>{title}</span>
          </span>
          <span
            className={`px-2 py-0.5 rounded border text-[11px] font-black tracking-wide ${getAgencyBadgeClasses(
              agency
            )}`}
          >
            {agency}
          </span>
          {destinationLabel && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
              <MapPin className="w-3 h-3 text-slate-400" />
              <span>{destinationLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
              status === 'ENTREGADO'
                ? 'bg-emerald-600 text-white border-emerald-700'
                : status === 'EN_AGENCIA_DESTINO'
                ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                : status === 'EN_TRANSITO'
                ? 'bg-sky-100 text-sky-900 border-sky-300'
                : status === 'DESPACHADO'
                ? 'bg-blue-100 text-blue-900 border-blue-300'
                : 'bg-amber-100 text-amber-900 border-amber-300'
            }`}
          >
            {getStepIcon(status, 'w-3.5 h-3.5')}
            <span>{currentLabel}</span>
          </span>
          <span className="text-[11px] font-mono font-bold text-slate-500">{progressPct}%</span>
        </div>
      </div>

      {/* Visual 5-Step Progress Bar */}
      <div className="space-y-2">
        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              status === 'ENTREGADO'
                ? 'bg-gradient-to-r from-amber-500 via-sky-500 to-emerald-500'
                : 'bg-gradient-to-r from-amber-500 via-blue-600 to-sky-500'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {SHIPPING_TRACKING_STEPS.map((step, idx) => {
            const isCompleted = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            const stepDate = tracking?.statusHistory?.[step.id];

            return (
              <div
                key={step.id}
                className={`p-2 rounded-lg border transition-colors ${
                  isCurrent
                    ? step.id === 'ENTREGADO'
                      ? 'bg-emerald-600 border-emerald-700 text-white shadow-2xs'
                      : 'bg-sky-600 border-sky-700 text-white shadow-2xs'
                    : isCompleted
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold leading-tight">
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <span
                      className={`shrink-0 ${
                        isCurrent ? 'text-white' : 'text-slate-300'
                      }`}
                    >
                      {getStepIcon(step.id, 'w-3.5 h-3.5')}
                    </span>
                  )}
                  <span className="truncate" title={step.label}>
                    {step.order}. {step.label}
                  </span>
                </div>
                {stepDate && (
                  <span
                    className={`block text-[9px] font-mono mt-0.5 pl-4.5 ${
                      isCurrent ? 'text-sky-100' : 'text-emerald-700'
                    }`}
                  >
                    {formatTrackingDate(stepDate)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Guide Number + 1-Click Copy + Direct Agency Portal Button */}
      <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
            Número de Guía ({agency})
          </span>
          {guideNumber ? (
            <span className="font-mono font-black text-base sm:text-lg text-slate-950 tracking-wider select-all break-all block mt-0.5">
              {guideNumber}
            </span>
          ) : (
            <span className="text-xs text-slate-400 italic block mt-0.5">
              Aún sin número de guía asignado · Te notificaremos apenas sea despachado
            </span>
          )}
          {tracking?.updatedAt && (
            <span className="text-[10px] text-slate-400 block mt-0.5">
              Actualizado: {formatTrackingDate(tracking.updatedAt)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {guideNumber && (
            <button
              type="button"
              onClick={handleCopyGuide}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-amber-300'
              }`}
            >
              {copied ? (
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
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
            title={`Abrir portal de rastreo de ${agency}: ${portalUrl}`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Rastrear en {agency}</span>
          </a>
        </div>
      </div>
    </div>
  );
};

interface ShipmentTrackingEditorProps {
  tracking?: ShipmentTrackingInfo | null;
  defaultAgency?: string;
  defaultGuideNumber?: string;
  defaultTrackingUrl?: string;
  agencyPresets?: ShippingAgencyLinkPreset[];
  onSave: (nextTracking: ShipmentTrackingInfo) => void;
  title?: string;
  compact?: boolean;
}

export const ShipmentTrackingEditor: React.FC<ShipmentTrackingEditorProps> = ({
  tracking,
  defaultAgency = 'ZOOM',
  defaultGuideNumber = '',
  defaultTrackingUrl = '',
  agencyPresets,
  onSave,
  title = 'Seguimiento de Envío y Rastreo',
  compact = false,
}) => {
  const initialAgency = (tracking?.agency || defaultAgency || 'ZOOM').trim().toUpperCase();
  const initialGuide = (tracking?.guideNumber || defaultGuideNumber || '').trim();
  const initialStatus: ShippingTrackingStatus = tracking?.status || 'RECIBIDO_TALLER';

  const [agency, setAgency] = useState<string>(initialAgency);
  const [guideNumber, setGuideNumber] = useState<string>(initialGuide);
  const [status, setStatus] = useState<ShippingTrackingStatus>(initialStatus);
  const [copied, setCopied] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Keep local state in sync when external updates occur (e.g. PDF auto-extraction or Firestore sync)
  useEffect(() => {
    const nextAgency = (tracking?.agency || defaultAgency || 'ZOOM').trim().toUpperCase();
    const nextGuide = (tracking?.guideNumber || defaultGuideNumber || '').trim();
    const nextStatus: ShippingTrackingStatus = tracking?.status || 'RECIBIDO_TALLER';
    setAgency(nextAgency);
    setGuideNumber(nextGuide);
    setStatus(nextStatus);
  }, [
    tracking?.agency,
    tracking?.guideNumber,
    tracking?.status,
    defaultAgency,
    defaultGuideNumber,
  ]);

  const currentIndex = getShippingTrackingStepIndex(status);
  const progressPct = Math.round(((currentIndex + 1) / SHIPPING_TRACKING_STEPS.length) * 100);

  const portalUrl = useMemo(() => {
    const agencyChanged =
      agency.trim().toUpperCase() !== (tracking?.agency || defaultAgency || '').trim().toUpperCase();
    return resolveShippingAgencyPortalUrl(
      agency,
      agencyChanged ? '' : tracking?.trackingUrl || defaultTrackingUrl,
      agencyPresets
    );
  }, [agency, tracking?.agency, tracking?.trackingUrl, defaultAgency, defaultTrackingUrl, agencyPresets]);

  const hasUnsavedChanges =
    agency.trim().toUpperCase() !== initialAgency ||
    guideNumber.trim() !== initialGuide ||
    status !== initialStatus;

  const persistTracking = (
    nextAgencyVal: string,
    nextGuideVal: string,
    nextStatusVal: ShippingTrackingStatus
  ) => {
    const now = new Date().toISOString();
    const cleanAgency = nextAgencyVal.trim().toUpperCase() || 'ZOOM';
    const cleanGuide = nextGuideVal.trim();
    const agencyChanged = cleanAgency !== initialAgency;
    const resolvedUrl = resolveShippingAgencyPortalUrl(
      cleanAgency,
      agencyChanged ? '' : tracking?.trackingUrl || defaultTrackingUrl,
      agencyPresets
    );

    const nextHistory: Partial<Record<ShippingTrackingStatus, string>> = {
      ...(tracking?.statusHistory || {}),
      [nextStatusVal]: tracking?.statusHistory?.[nextStatusVal] || now,
    };

    const payload: ShipmentTrackingInfo = {
      agency: cleanAgency,
      guideNumber: cleanGuide,
      status: nextStatusVal,
      trackingUrl: resolvedUrl,
      updatedAt: now,
      statusHistory: nextHistory,
    };

    onSave(payload);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2200);
  };

  const handleSave = () => {
    persistTracking(agency, guideNumber, status);
  };

  const handleCopyGuide = async () => {
    const trimmed = guideNumber.trim();
    if (!trimmed) return;
    const ok = await copyTextToClipboard(trimmed);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className={`rounded-xl border border-sky-200 bg-sky-50/60 ${
        compact ? 'p-3 space-y-3' : 'p-4 space-y-3.5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-sky-950 inline-flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-sky-600" />
            <span>{title}</span>
          </span>
          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-800">
            {getShippingTrackingStatusLabel(status)} · {progressPct}%
          </span>
        </div>

        <div className="flex items-center gap-2">
          {justSaved && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md">
              <Check className="w-3 h-3" />
              <span>Guardado</span>
            </span>
          )}
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-2xs transition-colors"
            title={`Abrir portal de rastreo de ${agency}: ${portalUrl}`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Rastrear en {agency}</span>
          </a>
        </div>
      </div>

      {/* Agency selector + Guide Number input + Copy + Save */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
        {/* Agency quick buttons */}
        <div className="lg:col-span-4 space-y-1">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
            Agencia de Envío
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {PRIMARY_SHIPPING_AGENCIES.map((ag) => {
              const isSelected = agency.trim().toUpperCase() === ag;
              return (
                <button
                  key={ag}
                  type="button"
                  onClick={() => setAgency(ag)}
                  className={`py-2 px-2 rounded-lg text-xs font-black tracking-wide border transition-all cursor-pointer ${
                    isSelected
                      ? `${getAgencyBadgeClasses(ag)} shadow-xs ring-2 ring-amber-400/60`
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {ag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Guide Number input + 1-click Copy */}
        <div className="lg:col-span-5 space-y-1">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
            Número de Guía
          </label>
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Package className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guideNumber}
                onChange={(e) => setGuideNumber(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSave();
                  }
                }}
                placeholder="Ej. 1511622014 o 08500123456"
                className="w-full pl-8 pr-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-hidden focus:border-sky-500"
              />
            </div>
            <button
              type="button"
              onClick={handleCopyGuide}
              disabled={!guideNumber.trim()}
              className={`px-2.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-amber-300'
              }`}
              title="Copiar número de guía con un clic"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiada' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        {/* Save Button */}
        <div className="lg:col-span-3">
          <button
            type="button"
            onClick={handleSave}
            className={`w-full py-2 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
              hasUnsavedChanges
                ? 'bg-sky-700 hover:bg-sky-800 text-white'
                : 'bg-slate-800 hover:bg-slate-900 text-white'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{hasUnsavedChanges ? 'Guardar Envío' : 'Actualizar Envío'}</span>
          </button>
        </div>
      </div>

      {/* 5-Step Interactive Visual Progress Bar */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <span>Estatus del Envío (clic en una etapa para actualizar)</span>
          <span className="font-mono text-sky-800">{progressPct}%</span>
        </div>

        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              status === 'ENTREGADO'
                ? 'bg-gradient-to-r from-amber-500 via-sky-500 to-emerald-500'
                : 'bg-gradient-to-r from-amber-500 via-blue-600 to-sky-500'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {SHIPPING_TRACKING_STEPS.map((step, idx) => {
            const isCompleted = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => {
                  setStatus(step.id);
                  persistTracking(agency, guideNumber, step.id);
                }}
                className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                  isCurrent
                    ? step.id === 'ENTREGADO'
                      ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                      : 'bg-sky-600 border-sky-700 text-white shadow-xs'
                    : isCompleted
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-sky-300 hover:bg-sky-50/70'
                }`}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold leading-tight">
                  {isCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <span className={isCurrent ? 'text-white shrink-0' : 'text-slate-400 shrink-0'}>
                      {getStepIcon(step.id, 'w-3.5 h-3.5')}
                    </span>
                  )}
                  <span className="truncate" title={step.label}>
                    {step.order}. {step.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
