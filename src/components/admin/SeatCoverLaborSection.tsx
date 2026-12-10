import React, { useMemo } from 'react';
import { Scissors, Sparkles, DollarSign, UserCheck, Calculator, Info, Layers } from 'lucide-react';
import {
  SeatCoverFabricationLabor,
  Technician,
  calculateFichaForroBreakdown,
} from '../../types';
import { useApp } from '../../context/AppContext';

export interface SeatCoverLaborDraft {
  cutterTechnicianId: string;
  cutterName: string;
  cutterPayUSD: string;
  sewerTechnicianId: string;
  sewerName: string;
  sewerPayUSD: string;
  materialCostUSD: string;
}

export const EMPTY_SEAT_COVER_LABOR_DRAFT: SeatCoverLaborDraft = {
  cutterTechnicianId: '',
  cutterName: '',
  cutterPayUSD: '',
  sewerTechnicianId: '',
  sewerName: '',
  sewerPayUSD: '',
  materialCostUSD: '',
};

export function createSeatCoverLaborDraft(
  labor?: SeatCoverFabricationLabor | null,
  defaultMaterialCostUSD?: number
): SeatCoverLaborDraft {
  if (!labor) {
    return {
      ...EMPTY_SEAT_COVER_LABOR_DRAFT,
      materialCostUSD:
        defaultMaterialCostUSD && defaultMaterialCostUSD > 0
          ? String(Math.round(defaultMaterialCostUSD * 100) / 100)
          : '',
    };
  }
  return {
    cutterTechnicianId: labor.cutterTechnicianId || '',
    cutterName: labor.cutterName || '',
    cutterPayUSD: labor.cutterPayUSD > 0 ? String(labor.cutterPayUSD) : '',
    sewerTechnicianId: labor.sewerTechnicianId || '',
    sewerName: labor.sewerName || '',
    sewerPayUSD: labor.sewerPayUSD > 0 ? String(labor.sewerPayUSD) : '',
    materialCostUSD:
      labor.materialCostUSD && labor.materialCostUSD > 0
        ? String(labor.materialCostUSD)
        : defaultMaterialCostUSD && defaultMaterialCostUSD > 0
          ? String(Math.round(defaultMaterialCostUSD * 100) / 100)
          : '',
  };
}

interface SeatCoverLaborSectionProps {
  value: SeatCoverLaborDraft;
  onChange: (next: SeatCoverLaborDraft) => void;
  technicians: Technician[];
  bcvRate: number;
  coverSalePriceUSD?: number;
  suggestedMaterialCostUSD?: number;
  compact?: boolean;
  title?: string;
}

const CUSTOM_TECH_VALUE = '__CUSTOM__';

const parseUsd = (raw: string): number => {
  const n = parseFloat(String(raw || '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

export const SeatCoverLaborSection: React.FC<SeatCoverLaborSectionProps> = ({
  value,
  onChange,
  technicians,
  bcvRate,
  coverSalePriceUSD = 0,
  suggestedMaterialCostUSD = 0,
  compact = false,
  title = 'Corte y Costura del Forro (Incluido en el Costo del Forro)',
}) => {
  const { fichasForros, insumosForros } = useApp();

  const handleApplyFichaForro = (fichaId: string) => {
    if (!fichaId) return;
    const ficha = fichasForros.find((f) => f.id === fichaId);
    if (!ficha) return;
    const breakdown = calculateFichaForroBreakdown(ficha, insumosForros);
    const matAndIndirect =
      Math.round((breakdown.costoMaterialesUSD + breakdown.costoIndirectoUSD) * 100) / 100;
    onChange({
      ...value,
      materialCostUSD: matAndIndirect > 0 ? String(matAndIndirect) : value.materialCostUSD,
      cutterPayUSD: breakdown.pagoCorteUSD > 0 ? String(breakdown.pagoCorteUSD) : value.cutterPayUSD,
      sewerPayUSD:
        breakdown.pagoCosturaUSD > 0 ? String(breakdown.pagoCosturaUSD) : value.sewerPayUSD,
    });
  };

  const sortedTechnicians = useMemo(() => {
    const active = technicians.filter((t) => t.active !== false);
    const inactive = technicians.filter((t) => t.active === false);
    const rank = (t: Technician) => {
      const spec = (t.specialty || '').toLowerCase();
      return spec.includes('tapic') || spec.includes('forro') || spec.includes('costur') ? 0 : 1;
    };
    return [
      ...active.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)),
      ...inactive.sort((a, b) => a.name.localeCompare(b.name)),
    ];
  }, [technicians]);

  const cutterSelectValue = useMemo(() => {
    if (value.cutterTechnicianId) return value.cutterTechnicianId;
    if (value.cutterName.trim()) {
      const matched = sortedTechnicians.find(
        (t) => t.name.trim().toLowerCase() === value.cutterName.trim().toLowerCase()
      );
      if (matched) return matched.id;
      return CUSTOM_TECH_VALUE;
    }
    return '';
  }, [value.cutterTechnicianId, value.cutterName, sortedTechnicians]);

  const sewerSelectValue = useMemo(() => {
    if (value.sewerTechnicianId) return value.sewerTechnicianId;
    if (value.sewerName.trim()) {
      const matched = sortedTechnicians.find(
        (t) => t.name.trim().toLowerCase() === value.sewerName.trim().toLowerCase()
      );
      if (matched) return matched.id;
      return CUSTOM_TECH_VALUE;
    }
    return '';
  }, [value.sewerTechnicianId, value.sewerName, sortedTechnicians]);

  const cutterPay = parseUsd(value.cutterPayUSD);
  const sewerPay = parseUsd(value.sewerPayUSD);
  const materialCost = parseUsd(value.materialCostUSD);
  const laborSubtotal = Math.round((cutterPay + sewerPay) * 100) / 100;
  const totalCoverCost = Math.round((materialCost + laborSubtotal) * 100) / 100;
  const safeSalePrice = Math.max(0, Math.round((Number(coverSalePriceUSD) || 0) * 100) / 100);
  const netMarginUSD = Math.round((safeSalePrice - totalCoverCost) * 100) / 100;
  const safeRate = bcvRate > 0 ? bcvRate : 1;

  const handleSelectCutter = (selected: string) => {
    if (!selected) {
      onChange({ ...value, cutterTechnicianId: '', cutterName: '' });
      return;
    }
    if (selected === CUSTOM_TECH_VALUE) {
      onChange({ ...value, cutterTechnicianId: '', cutterName: value.cutterName || '' });
      return;
    }
    const tech = sortedTechnicians.find((t) => t.id === selected);
    onChange({
      ...value,
      cutterTechnicianId: tech ? tech.id : '',
      cutterName: tech ? tech.name : '',
    });
  };

  const handleSelectSewer = (selected: string) => {
    if (!selected) {
      onChange({ ...value, sewerTechnicianId: '', sewerName: '' });
      return;
    }
    if (selected === CUSTOM_TECH_VALUE) {
      onChange({ ...value, sewerTechnicianId: '', sewerName: value.sewerName || '' });
      return;
    }
    const tech = sortedTechnicians.find((t) => t.id === selected);
    onChange({
      ...value,
      sewerTechnicianId: tech ? tech.id : '',
      sewerName: tech ? tech.name : '',
    });
  };

  return (
    <div
      className={`rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/75 via-white to-orange-50/50 ${
        compact ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Scissors className="w-4 h-4" />
          </div>
          <div>
            <h4 className={`${compact ? 'text-xs' : 'text-sm'} font-black text-slate-900`}>
              {title}
            </h4>
            <p className="text-[11px] text-slate-600">
              El pago de corte y costura se registra dentro del costo interno del forro (no se suma al cliente).
            </p>
          </div>
        </div>
        {suggestedMaterialCostUSD > 0 && !value.materialCostUSD && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                materialCostUSD: String(Math.round(suggestedMaterialCostUSD * 100) / 100),
              })
            }
            className="text-[11px] font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 px-2.5 py-1 rounded-lg transition-colors"
          >
            Usar costo base (${suggestedMaterialCostUSD.toFixed(2)})
          </button>
        )}
      </div>

      {/* Selector rápido desde Fichas Técnicas / Escandallo */}
      {fichasForros.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-amber-200/80 rounded-xl px-3 py-2">
          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 shrink-0">
            <Layers className="w-3.5 h-3.5 text-amber-600" />
            Cargar costos desde Escandallo:
          </span>
          <select
            defaultValue=""
            onChange={(e) => {
              handleApplyFichaForro(e.target.value);
              e.target.value = '';
            }}
            className="w-full sm:w-auto sm:min-w-[230px] px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-slate-50 text-slate-800 focus:ring-2 focus:ring-amber-500 outline-none"
          >
            <option value="">-- Elegir modelo de ficha técnica --</option>
            {fichasForros.map((f) => {
              const bd = calculateFichaForroBreakdown(f, insumosForros);
              return (
                <option key={f.id} value={f.id}>
                  {f.modeloMoto} (Costo: ${bd.costoTotalCalculadoUSD.toFixed(2)})
                </option>
              );
            })}
          </select>
        </div>
      )}

      {/* Cortador y Cosedor */}
      <div className={`grid grid-cols-1 ${compact ? 'gap-2.5' : 'md:grid-cols-2 gap-3.5'}`}>
        {/* CORTADOR */}
        <div className="bg-white border border-amber-200/80 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-amber-600" />
              ¿Quién lo cortó?
            </span>
            {cutterPay > 0 && (
              <span className="text-[11px] font-bold text-amber-700">
                Bs. {(cutterPay * safeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-7">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Cortador / Tapicero
              </label>
              <select
                value={cutterSelectValue}
                onChange={(e) => handleSelectCutter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-amber-500 outline-none"
              >
                <option value="">-- Seleccionar cortador --</option>
                {sortedTechnicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                    {tech.specialty ? ` (${tech.specialty})` : ''}
                  </option>
                ))}
                <option value={CUSTOM_TECH_VALUE}>Otro (escribir nombre)...</option>
              </select>
              {cutterSelectValue === CUSTOM_TECH_VALUE && (
                <input
                  type="text"
                  value={value.cutterName}
                  onChange={(e) =>
                    onChange({ ...value, cutterTechnicianId: '', cutterName: e.target.value })
                  }
                  placeholder="Nombre del cortador..."
                  className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-amber-300 rounded-lg bg-amber-50/40 focus:ring-2 focus:ring-amber-500 outline-none"
                />
              )}
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Pago Corte ($)
              </label>
              <div className="relative">
                <DollarSign className="w-3.5 h-3.5 text-amber-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={value.cutterPayUSD}
                  onChange={(e) => onChange({ ...value, cutterPayUSD: e.target.value })}
                  placeholder="0.00"
                  className="w-full pl-7 pr-2.5 py-2 text-xs font-black text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* COSEDOR */}
        <div className="bg-white border border-orange-200/80 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-orange-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-orange-600" />
              ¿Quién lo cosió?
            </span>
            {sewerPay > 0 && (
              <span className="text-[11px] font-bold text-orange-700">
                Bs. {(sewerPay * safeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-7">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Cosedor / Costurero
              </label>
              <select
                value={sewerSelectValue}
                onChange={(e) => handleSelectSewer(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-orange-500 outline-none"
              >
                <option value="">-- Seleccionar cosedor --</option>
                {sortedTechnicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                    {tech.specialty ? ` (${tech.specialty})` : ''}
                  </option>
                ))}
                <option value={CUSTOM_TECH_VALUE}>Otro (escribir nombre)...</option>
              </select>
              {sewerSelectValue === CUSTOM_TECH_VALUE && (
                <input
                  type="text"
                  value={value.sewerName}
                  onChange={(e) =>
                    onChange({ ...value, sewerTechnicianId: '', sewerName: e.target.value })
                  }
                  placeholder="Nombre del cosedor..."
                  className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-orange-300 rounded-lg bg-orange-50/40 focus:ring-2 focus:ring-orange-500 outline-none"
                />
              )}
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Pago Costura ($)
              </label>
              <div className="relative">
                <DollarSign className="w-3.5 h-3.5 text-orange-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={value.sewerPayUSD}
                  onChange={(e) => onChange({ ...value, sewerPayUSD: e.target.value })}
                  placeholder="0.00"
                  className="w-full pl-7 pr-2.5 py-2 text-xs font-black text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Costo base de tela / materiales + Resumen de Costo del Forro */}
      <div className="bg-slate-900 text-white rounded-xl p-3 sm:p-3.5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-extrabold tracking-tight">
              Estructura de Costo del Forro
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
              Material / Tela ($):
            </label>
            <div className="relative w-24">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-amber-300 font-bold">
                $
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={value.materialCostUSD}
                onChange={(e) => onChange({ ...value, materialCostUSD: e.target.value })}
                placeholder="0.00"
                className="w-full pl-5 pr-2 py-1 text-xs font-bold bg-slate-800 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-amber-400 outline-none"
              />
            </div>
          </div>
        </div>

        <div className={`grid ${safeSalePrice > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'} gap-2`}>
          <div className="bg-slate-800/80 rounded-lg px-2.5 py-2 border border-slate-700/70">
            <p className="text-[10px] text-slate-400 font-semibold uppercase">Corte + Costura</p>
            <p className="text-sm font-black text-amber-300">${laborSubtotal.toFixed(2)}</p>
            <p className="text-[10px] text-slate-400">
              ${cutterPay.toFixed(2)} + ${sewerPay.toFixed(2)}
            </p>
          </div>

          <div className="bg-slate-800/80 rounded-lg px-2.5 py-2 border border-amber-500/40">
            <p className="text-[10px] text-amber-300 font-bold uppercase">Costo Total Forro</p>
            <p className="text-sm font-black text-white">${totalCoverCost.toFixed(2)}</p>
            <p className="text-[10px] text-slate-400">
              Bs. {(totalCoverCost * safeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>

          {safeSalePrice > 0 && (
            <>
              <div className="bg-slate-800/80 rounded-lg px-2.5 py-2 border border-slate-700/70">
                <p className="text-[10px] text-slate-400 font-semibold uppercase">Precio Forro</p>
                <p className="text-sm font-black text-sky-300">${safeSalePrice.toFixed(2)}</p>
                <p className="text-[10px] text-slate-400">Valor al cliente</p>
              </div>

              <div className="bg-slate-800/80 rounded-lg px-2.5 py-2 border border-slate-700/70">
                <p className="text-[10px] text-slate-400 font-semibold uppercase">Utilidad Neta</p>
                <p
                  className={`text-sm font-black ${
                    netMarginUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ${netMarginUSD.toFixed(2)}
                </p>
                <p className="text-[10px] text-slate-400">
                  {safeSalePrice > 0
                    ? `${Math.round((netMarginUSD / safeSalePrice) * 100)}% margen`
                    : '—'}
                </p>
              </div>
            </>
          )}

          {safeSalePrice <= 0 && (
            <div className="bg-slate-800/80 rounded-lg px-2.5 py-2 border border-slate-700/70 col-span-2 sm:col-span-1">
              <p className="text-[10px] text-slate-400 font-semibold uppercase">Comisiones</p>
              <p className="text-[11px] font-bold text-emerald-300 flex items-center gap-1 mt-0.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                Auto-sync
              </p>
              <p className="text-[10px] text-slate-400">Pasa a Comisiones</p>
            </div>
          )}
        </div>

        <p className="text-[10px] text-slate-400 flex items-start gap-1.5 leading-snug">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Al guardar, los pagos de corte y costura se registran automáticamente en{' '}
            <strong className="text-slate-200">Comisiones de Taller</strong> para su liquidación y quedan reflejados dentro del costo del forro.
          </span>
        </p>
      </div>
    </div>
  );
};

interface SeatCoverLaborSummaryBadgeProps {
  labor?: SeatCoverFabricationLabor | null;
  bcvRate?: number;
  coverSalePriceUSD?: number;
  compact?: boolean;
  onEditClick?: () => void;
}

export const SeatCoverLaborSummaryBadge: React.FC<SeatCoverLaborSummaryBadgeProps> = ({
  labor,
  bcvRate = 1,
  coverSalePriceUSD,
  compact = false,
  onEditClick,
}) => {
  if (!labor) return null;
  const cutterPay = Number(labor.cutterPayUSD) || 0;
  const sewerPay = Number(labor.sewerPayUSD) || 0;
  const materialCost = Number(labor.materialCostUSD) || 0;
  const totalCost =
    labor.totalCoverCostUSD !== undefined
      ? Number(labor.totalCoverCostUSD)
      : Math.round((materialCost + cutterPay + sewerPay) * 100) / 100;
  const refPrice =
    coverSalePriceUSD !== undefined && coverSalePriceUSD > 0
      ? coverSalePriceUSD
      : Number(labor.coverSalePriceUSD) || 0;
  const hasAny =
    Boolean(labor.cutterName) ||
    Boolean(labor.sewerName) ||
    cutterPay > 0 ||
    sewerPay > 0 ||
    materialCost > 0;

  if (!hasAny) return null;

  const safeRate = bcvRate > 0 ? bcvRate : 1;

  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/75 ${
        compact ? 'px-2.5 py-2 space-y-1.5' : 'px-3.5 py-2.5 space-y-2'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-black text-amber-900 flex items-center gap-1.5">
          <Scissors className="w-3.5 h-3.5 text-amber-600" />
          Costo Interno del Forro (Corte y Costura)
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black text-slate-900 bg-white border border-amber-300 px-2 py-0.5 rounded-md">
            Costo Forro: ${totalCost.toFixed(2)}
            {refPrice > 0 && (
              <span className="ml-1.5 text-emerald-700">
                (Margen: ${(refPrice - totalCost).toFixed(2)})
              </span>
            )}
          </span>
          {onEditClick && (
            <button
              type="button"
              onClick={onEditClick}
              className="text-[11px] font-bold text-amber-800 hover:text-amber-950 underline"
            >
              Editar
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {(labor.cutterName || cutterPay > 0) && (
          <span className="inline-flex items-center gap-1 bg-white border border-amber-200 text-slate-800 px-2 py-0.5 rounded-lg font-semibold">
            <Scissors className="w-3 h-3 text-amber-600" />
            <span>Cortó:</span>
            <strong className="text-slate-900">{labor.cutterName || 'Sin asignar'}</strong>
            <span className="text-amber-800 font-black">(${cutterPay.toFixed(2)})</span>
          </span>
        )}
        {(labor.sewerName || sewerPay > 0) && (
          <span className="inline-flex items-center gap-1 bg-white border border-orange-200 text-slate-800 px-2 py-0.5 rounded-lg font-semibold">
            <Sparkles className="w-3 h-3 text-orange-600" />
            <span>Cosió:</span>
            <strong className="text-slate-900">{labor.sewerName || 'Sin asignar'}</strong>
            <span className="text-orange-800 font-black">(${sewerPay.toFixed(2)})</span>
          </span>
        )}
        {materialCost > 0 && (
          <span className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-lg font-semibold">
            <span>Material/Tela:</span>
            <strong className="text-slate-900">${materialCost.toFixed(2)}</strong>
          </span>
        )}
        {!compact && totalCost > 0 && (
          <span className="text-[10px] text-amber-800 font-medium">
            ≈ Bs. {(totalCost * safeRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        )}
      </div>
    </div>
  );
};
