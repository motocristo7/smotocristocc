import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Layers,
  MessageCircle,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { ProductVariant } from '../../types';
import { formatProductVariantLabel } from '../../utils/productVariants';
import {
  COMPANY_WHATSAPP_DISPLAY,
  DEFAULT_THERMAL_LABEL_LAYOUT,
  encodeCostToLetters,
  formatShortDateDDMMYY,
  getLocalTodayYmd,
  LABEL_HEIGHT_PX,
  LABEL_WIDTH_PX,
  loadThermalLabelLayout,
  printThermalLabel,
  renderThermalLabelToCanvas,
  resolveBarcodeEncoding,
  saveThermalLabelLayout,
  sendThermalLabelToWhatsApp,
  ThermalLabelData,
  ThermalLabelLayoutConfig,
} from '../../utils/thermalLabel';

export interface ThermalLabelVariantItem {
  id: string;
  label: string;
  sku: string;
  barcode?: string;
  costUSD: number;
  salePriceRefUSD: number;
  invoiceDate?: string;
}

export interface ThermalLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  sku: string;
  description: string;
  barcode?: string;
  costUSD: number;
  salePriceRefUSD: number;
  warehouseLocation?: string;
  defaultInvoiceDateYmd?: string | null;
  variants?: ThermalLabelVariantItem[];
  initialVariantId?: string;
  zIndexClass?: string;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

export const mapProductVariantsForLabel = (
  variants: ProductVariant[] | undefined,
  fallbackCostUSD: number,
  fallbackPriceRefUSD: number,
  resolveVariantPriceRef?: (v: ProductVariant) => number,
  variantSizeLabel?: string
): ThermalLabelVariantItem[] => {
  if (!Array.isArray(variants) || variants.length === 0) return [];
  return variants.map((v, idx) => ({
    id: v.id || String(idx),
    label: formatProductVariantLabel(v, variantSizeLabel) || v.sku || `Variante ${idx + 1}`,
    sku: (v.sku || '').trim(),
    barcode: (v.barcode || '').trim() || undefined,
    costUSD:
      typeof v.costPrice === 'number' && v.costPrice > 0
        ? v.costPrice
        : fallbackCostUSD,
    salePriceRefUSD: resolveVariantPriceRef
      ? resolveVariantPriceRef(v)
      : typeof v.salePriceRefUSD === 'number' && v.salePriceRefUSD > 0
      ? v.salePriceRefUSD
      : fallbackPriceRefUSD,
    invoiceDate: (v.invoiceDate || '').trim() || undefined,
  }));
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (next: number) => void;
}

const SizeSliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  unit = 'px',
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="font-semibold text-slate-700">{label}</span>
      <span className="font-mono font-bold text-slate-900 tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-amber-600"
    />
  </div>
);

export const ThermalLabelModal: React.FC<ThermalLabelModalProps> = ({
  isOpen,
  onClose,
  title,
  sku,
  description,
  barcode,
  costUSD,
  salePriceRefUSD,
  warehouseLocation,
  defaultInvoiceDateYmd,
  variants = [],
  initialVariantId,
  zIndexClass = 'z-[70]',
  onToast,
}) => {
  const [invoiceDateYmd, setInvoiceDateYmd] = useState<string>(
    defaultInvoiceDateYmd || getLocalTodayYmd()
  );
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [copies, setCopies] = useState<string>('1');
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [layout, setLayout] = useState<ThermalLabelLayoutConfig>(() =>
    loadThermalLabelLayout()
  );
  const [showSizeControls, setShowSizeControls] = useState<boolean>(true);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCopies('1');
    setLayout(loadThermalLabelLayout());
    if (variants.length > 0) {
      const foundVariant =
        (initialVariantId && variants.find((v) => v.id === initialVariantId)) || variants[0];
      setSelectedVariantId(foundVariant.id);
      setInvoiceDateYmd(
        (foundVariant.invoiceDate || '').trim() || defaultInvoiceDateYmd || getLocalTodayYmd()
      );
    } else {
      setSelectedVariantId('');
      setInvoiceDateYmd(defaultInvoiceDateYmd || getLocalTodayYmd());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialVariantId]);

  const updateLayoutField = (field: keyof ThermalLabelLayoutConfig, value: number) => {
    setLayout((prev) => {
      const next = { ...prev, [field]: value };
      saveThermalLabelLayout(next);
      return next;
    });
  };

  const handleResetLayout = () => {
    const defaults = { ...DEFAULT_THERMAL_LABEL_LAYOUT };
    setLayout(defaults);
    saveThermalLabelLayout(defaults);
  };

  const activeVariant = useMemo(() => {
    if (variants.length === 0) return null;
    return variants.find((v) => v.id === selectedVariantId) || variants[0];
  }, [variants, selectedVariantId]);

  const resolvedSku = (activeVariant?.sku || sku || 'S/C').trim();
  const rawBarcode = ((activeVariant ? activeVariant.barcode : barcode) || '').trim();
  const usingSkuAsBarcode = !rawBarcode && resolvedSku !== '' && resolvedSku !== 'S/C';
  const effectiveBarcode = rawBarcode || (usingSkuAsBarcode ? resolvedSku : '');

  const effectiveLabelData = useMemo<ThermalLabelData>(() => {
    const baseDesc = (description || title || 'Repuesto').trim();
    const resolvedDesc =
      activeVariant && activeVariant.label
        ? `${baseDesc} - ${activeVariant.label}`
        : baseDesc;

    return {
      sku: resolvedSku,
      invoiceDateYmd: invoiceDateYmd || getLocalTodayYmd(),
      costUSD: activeVariant ? activeVariant.costUSD : costUSD,
      description: resolvedDesc,
      barcode: effectiveBarcode || undefined,
      warehouseLocation: (warehouseLocation || '').trim() || undefined,
      salePriceRefUSD: activeVariant ? activeVariant.salePriceRefUSD : salePriceRefUSD,
      layout,
    };
  }, [
    activeVariant,
    costUSD,
    description,
    effectiveBarcode,
    invoiceDateYmd,
    layout,
    resolvedSku,
    salePriceRefUSD,
    title,
    warehouseLocation,
  ]);

  const barcodeEncoding = useMemo(
    () => resolveBarcodeEncoding(effectiveLabelData.barcode),
    [effectiveLabelData.barcode]
  );

  const encodedCost = useMemo(
    () => encodeCostToLetters(effectiveLabelData.costUSD),
    [effectiveLabelData.costUSD]
  );

  const encodedPriceRef = useMemo(
    () => encodeCostToLetters(effectiveLabelData.salePriceRefUSD),
    [effectiveLabelData.salePriceRefUSD]
  );

  useEffect(() => {
    if (!isOpen) return;
    const canvas = renderThermalLabelToCanvas(effectiveLabelData);
    if (canvas) {
      setPreviewDataUrl(canvas.toDataURL('image/png'));
    } else {
      setPreviewDataUrl('');
    }
  }, [isOpen, effectiveLabelData]);

  if (!isOpen) return null;

  const parsedCopies = Math.max(1, Math.min(50, parseInt(copies, 10) || 1));

  const handleSendWhatsApp = async () => {
    setIsSendingWhatsApp(true);
    try {
      const result = await sendThermalLabelToWhatsApp(effectiveLabelData);
      if (!result.ok) {
        onToast?.('No se pudo preparar la imagen de la etiqueta para WhatsApp.', 'error');
      } else if (result.sharedFile) {
        onToast?.(`Imagen de etiqueta lista para enviar a WhatsApp (${COMPANY_WHATSAPP_DISPLAY})`);
      } else if (result.imageCopied) {
        onToast?.(
          `Imagen copiada sin texto. En WhatsApp (${COMPANY_WHATSAPP_DISPLAY}) solo presiona Ctrl+V y Enviar.`
        );
      } else {
        onToast?.(
          `Abriendo WhatsApp de la empresa (${COMPANY_WHATSAPP_DISPLAY}) sin texto.`
        );
      }
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handlePrint = () => {
    const ok = printThermalLabel(effectiveLabelData, parsedCopies);
    if (ok) {
      onToast?.(
        `Enviando ${parsedCopies} ${parsedCopies === 1 ? 'etiqueta' : 'etiquetas'} (50x30mm) a impresión`
      );
    } else {
      onToast?.('No se pudo iniciar la impresión de la etiqueta.', 'error');
    }
  };

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="thermal-label-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3
                id="thermal-label-modal-title"
                className="font-bold text-sm sm:text-base leading-tight truncate"
              >
                Etiqueta Térmica (50×30 mm)
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Alta resolución 300 DPI ({LABEL_WIDTH_PX}×{LABEL_HEIGHT_PX} px) · Escala exacta 50:30
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar vista previa de etiqueta"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {variants.length > 0 && (
              <div className="sm:col-span-2">
                <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>Variante para la etiqueta</span>
                </label>
                <select
                  value={activeVariant?.id || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedVariantId(nextId);
                    const nextVar = variants.find((v) => v.id === nextId);
                    setInvoiceDateYmd(
                      (nextVar?.invoiceDate || '').trim() ||
                        defaultInvoiceDateYmd ||
                        getLocalTodayYmd()
                    );
                  }}
                  className="w-full p-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-hidden focus:border-amber-500"
                >
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} · SKU: {v.sku || 'S/C'} · Barra: {v.barcode || v.sku || 'Sin código'}
                      {v.invoiceDate ? ` · ${formatShortDateDDMMYY(v.invoiceDate)}` : ''} · ${v.salePriceRefUSD.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>Fecha de factura (DD/MM/AA)</span>
                {activeVariant?.invoiceDate && (
                  <span className="text-[10px] font-medium text-indigo-700">(variante)</span>
                )}
              </label>
              <input
                type="date"
                value={invoiceDateYmd}
                onChange={(e) => setInvoiceDateYmd(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900 focus:outline-hidden focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Copias al imprimir
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={copies}
                onChange={(e) => setCopies(e.target.value)}
                onBlur={() => setCopies(String(parsedCopies))}
                className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900 focus:outline-hidden focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Exact 50:30 Preview Canvas */}
          <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 sm:p-5 flex flex-col items-center gap-2.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Vista previa exacta (50mm × 30mm)
            </span>
            <div className="w-full max-w-[460px] aspect-[50/30] bg-white rounded-md shadow-md border border-slate-300 overflow-hidden flex items-center justify-center">
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt={`Vista previa etiqueta 50x30mm ${effectiveLabelData.sku}`}
                  className="w-full h-full object-contain block"
                />
              ) : (
                <span className="text-xs text-slate-400">Generando vista previa…</span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-600 font-mono">
              <span>SKU: <strong>{effectiveLabelData.sku}</strong></span>
              <span>Fecha: <strong>{formatShortDateDDMMYY(effectiveLabelData.invoiceDateYmd)}</strong></span>
              <span>C: <strong>{encodedCost}</strong></span>
              <span>Ref: <strong>"{encodedPriceRef}"</strong></span>
              <span>
                Barra: <strong>{barcodeEncoding ? barcodeEncoding.type : 'Sin código'}</strong>
              </span>
            </div>
          </div>

          {/* Per-Section Size Editor */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white border-b border-slate-200">
              <button
                type="button"
                onClick={() => setShowSizeControls((prev) => !prev)}
                className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Tamaño de cada sección</span>
                <span className="text-[10px] font-normal text-slate-500">
                  ({showSizeControls ? 'ocultar' : 'mostrar'} · se guarda automático)
                </span>
              </button>
              <button
                type="button"
                onClick={handleResetLayout}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors"
                title="Restablecer tamaños predeterminados"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Restablecer</span>
              </button>
            </div>

            {showSizeControls && (
              <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
                <SizeSliderRow
                  label="Encabezado (SKU · Fecha · C)"
                  value={layout.headerSize}
                  min={14}
                  max={32}
                  onChange={(v) => updateLayoutField('headerSize', v)}
                />
                <SizeSliderRow
                  label="Descripción del repuesto"
                  value={layout.descSize}
                  min={16}
                  max={40}
                  onChange={(v) => updateLayoutField('descSize', v)}
                />
                <SizeSliderRow
                  label="Altura código de barras"
                  value={layout.barcodeHeight}
                  min={38}
                  max={165}
                  onChange={(v) => updateLayoutField('barcodeHeight', v)}
                />
                <SizeSliderRow
                  label="Ancho código de barras"
                  value={layout.barcodeWidthPct}
                  min={45}
                  max={100}
                  unit="%"
                  onChange={(v) => updateLayoutField('barcodeWidthPct', v)}
                />
                <SizeSliderRow
                  label="Texto / números del código"
                  value={layout.barcodeTextSize}
                  min={12}
                  max={30}
                  onChange={(v) => updateLayoutField('barcodeTextSize', v)}
                />
                <SizeSliderRow
                  label="Ubicación (pie izquierdo)"
                  value={layout.footerUbicSize}
                  min={14}
                  max={32}
                  onChange={(v) => updateLayoutField('footerUbicSize', v)}
                />
                <div className="sm:col-span-2 sm:max-w-[calc(50%-0.625rem)]">
                  <SizeSliderRow
                    label='Precio Ref: "…" (pie derecho)'
                    value={layout.footerRefSize}
                    min={16}
                    max={40}
                    onChange={(v) => updateLayoutField('footerRefSize', v)}
                  />
                </div>
              </div>
            )}
          </div>

          {!barcodeEncoding && (
            <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Sin código para generar barras</p>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  Agrega un código de barras o SKU en la ficha del repuesto o variante para generar un código escaneable (EAN-8, EAN-13 o Code 128).
                </p>
              </div>
            </div>
          )}

          {usingSkuAsBarcode && barcodeEncoding && (
            <p className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 text-center">
              Esta variante no tiene código de barra propio asignado; se generó su código escaneable <strong>Code 128</strong> usando el SKU <strong>{resolvedSku}</strong>.
            </p>
          )}

          {/* Read-only quick note */}
          <p className="text-[11px] text-slate-500 text-center">
            Clave aplicada (mayúsculas y minúsculas):{' '}
            <span className="font-mono font-semibold text-slate-700">
              1=C · 2=R · 3=I · 4=S · 5=T · 6=O · 7=c · 8=E · 9=N · 0=t
            </span>
          </p>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => void handleSendWhatsApp()}
            disabled={isSendingWhatsApp}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            title={`Enviar etiqueta al WhatsApp de la empresa (${COMPANY_WHATSAPP_DISPLAY})`}
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isSendingWhatsApp
                ? 'Abriendo…'
                : `Enviar a WhatsApp (${COMPANY_WHATSAPP_DISPLAY})`}
            </span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Imprimir (50x30mm)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
