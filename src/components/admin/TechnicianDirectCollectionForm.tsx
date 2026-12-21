import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ServiceOrder, ServiceOrderPaymentRecord } from '../../types';
import { computeDirectCollectionMath } from '../../utils/technicianDirectCollection';
import { getLocalTodayISO } from '../../utils/taskNotifications';
import { formatBs, formatUSD } from '../../utils/whatsapp';
import { AlertCircle, CheckCircle2, UserCheck, Info } from 'lucide-react';

interface TechnicianDirectCollectionFormProps {
  order: ServiceOrder;
  editingPayment?: ServiceOrderPaymentRecord;
  defaultAmountUSD?: number;
  onSuccess: (message: string) => void;
  onCancel?: () => void;
}

export const TechnicianDirectCollectionForm: React.FC<TechnicianDirectCollectionFormProps> = ({
  order,
  editingPayment,
  defaultAmountUSD,
  onSuccess,
  onCancel,
}) => {
  const {
    technicians,
    settings,
    recordTechnicianDirectCollection,
    updateTechnicianDirectCollection,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const usdtRate = settings.usdtRate || bcvRate;
  const prevDc = editingPayment?.directCollection;

  const initialTechId =
    prevDc?.technicianId ||
    order.assignedTechnicianId ||
    technicians.find((t) => t.name.toLowerCase() === (order.assignedTechnician || '').toLowerCase())?.id ||
    technicians[0]?.id ||
    '';
  const initialTech = technicians.find((t) => t.id === initialTechId);
  const defaultBase =
    prevDc?.commissionBaseUSD ??
    (order.laborCost > 0 ? order.laborCost : order.totalCost || 0);

  const [technicianId, setTechnicianId] = useState(initialTechId);
  const [collectedCurrency, setCollectedCurrency] = useState<'USD' | 'BS'>(
    prevDc?.collectedCurrency || 'USD'
  );
  const [amountInput, setAmountInput] = useState(
    prevDc
      ? String(prevDc.collectedAmountNative)
      : defaultAmountUSD && defaultAmountUSD > 0
      ? defaultAmountUSD.toFixed(2)
      : ''
  );
  const [rateType, setRateType] = useState<'BCV' | 'USDT' | 'MANUAL'>(
    prevDc?.rateType || 'BCV'
  );
  const [rateInput, setRateInput] = useState(
    prevDc ? String(prevDc.rateApplied) : bcvRate.toFixed(2)
  );
  const [commissionMode, setCommissionMode] = useState<'PERCENT' | 'FIXED'>(
    prevDc?.commissionMode || 'PERCENT'
  );
  const [commissionBaseInput, setCommissionBaseInput] = useState(
    defaultBase > 0 ? defaultBase.toFixed(2) : '0'
  );
  const [commissionRateInput, setCommissionRateInput] = useState(
    String(prevDc?.commissionRatePct ?? initialTech?.commissionRate ?? 50)
  );
  const [commissionFixedInput, setCommissionFixedInput] = useState(
    prevDc?.commissionFixedUSD !== undefined ? String(prevDc.commissionFixedUSD) : ''
  );
  const [collectionDate, setCollectionDate] = useState(
    prevDc?.collectionDate || getLocalTodayISO()
  );
  const [reference, setReference] = useState(prevDc?.reference || order.orderNumber);
  const [notes, setNotes] = useState(prevDc?.notes || '');
  const [markAsFullPayment, setMarkAsFullPayment] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleRateTypeChange = (nextType: 'BCV' | 'USDT' | 'MANUAL') => {
    setRateType(nextType);
    if (nextType === 'BCV') setRateInput(bcvRate.toFixed(2));
    if (nextType === 'USDT') setRateInput(usdtRate.toFixed(2));
  };

  const handleTechChange = (nextId: string) => {
    setTechnicianId(nextId);
    const t = technicians.find((x) => x.id === nextId);
    if (t && !prevDc) {
      setCommissionRateInput(String(t.commissionRate));
    }
  };

  const preview = useMemo(() => {
    const rateApplied = Math.max(0.0001, parseFloat(rateInput) || bcvRate);
    return computeDirectCollectionMath({
      collectedCurrency,
      collectedAmountNative: parseFloat(amountInput) || 0,
      rateApplied,
      commissionBaseUSD: parseFloat(commissionBaseInput) || 0,
      commissionMode,
      commissionRatePct: parseFloat(commissionRateInput) || 0,
      commissionFixedUSD: parseFloat(commissionFixedInput) || 0,
    });
  }, [
    collectedCurrency,
    amountInput,
    rateInput,
    bcvRate,
    commissionBaseInput,
    commissionMode,
    commissionRateInput,
    commissionFixedInput,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!technicianId) {
      setError('Selecciona el técnico que cobró la orden.');
      return;
    }
    const native = parseFloat(amountInput) || 0;
    if (native <= 0) {
      setError('Ingresa el monto cobrado mayor a 0.');
      return;
    }
    const rateApplied = parseFloat(rateInput) || 0;
    if (rateApplied <= 0) {
      setError('Ingresa una tasa de referencia válida mayor a 0.');
      return;
    }

    const payload = {
      technicianId,
      collectedCurrency,
      collectedAmountNative: native,
      rateType,
      rateApplied,
      commissionBaseUSD: Math.max(0, parseFloat(commissionBaseInput) || 0),
      commissionMode,
      commissionRatePct: Math.min(100, Math.max(0, parseFloat(commissionRateInput) || 0)),
      commissionFixedUSD:
        commissionMode === 'FIXED' ? Math.max(0, parseFloat(commissionFixedInput) || 0) : undefined,
      collectionDate,
      reference: reference.trim() || order.orderNumber,
      notes: notes.trim() || undefined,
    };

    if (editingPayment) {
      const updated = updateTechnicianDirectCollection(order.id, editingPayment.id, payload);
      if (!updated) {
        setError('No se pudo actualizar el registro.');
        return;
      }
      onSuccess(`Cobro directo de orden #${order.orderNumber} actualizado.`);
      return;
    }

    const res = recordTechnicianDirectCollection(order.id, {
      ...payload,
      markAsFullPayment,
    });
    if (!res) {
      setError('No se pudo registrar el cobro directo. Verifica técnico y monto.');
      return;
    }
    const dc = res.paymentRecord.directCollection;
    onSuccess(
      `Orden #${order.orderNumber} marcada como cobrada por ${dc?.technicianName}. Deuda neta USD: ${formatUSD(dc?.netDebtUSD || 0)}.`
    );
  };

  if (technicians.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        No hay técnicos registrados aún. Crea al técnico en la sección de Técnicos / Comisiones para registrar cobros directos.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2 text-[11px]">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>
          <strong>No suma saldo disponible en caja/banco.</strong> La orden queda conciliada y la deuda neta fijada en USD se carga al técnico en <em>Equipo y Reportes → Deudas Taller</em>.
        </span>
      </div>

      {error && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Técnico que cobró *</label>
          <select
            required
            value={technicianId}
            onChange={(e) => handleTechChange(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
          >
            {technicians.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.commissionRate}%)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Fecha de cobro *</label>
          <input
            type="date"
            required
            value={collectionDate}
            onChange={(e) => setCollectionDate(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-mono"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Moneda de cobro</label>
          <div className="grid grid-cols-2 gap-1 bg-white border border-slate-300 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setCollectedCurrency('USD')}
              className={`py-1.5 rounded-md font-bold text-[11px] cursor-pointer ${
                collectedCurrency === 'USD' ? 'bg-emerald-600 text-white' : 'text-slate-600'
              }`}
            >
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => setCollectedCurrency('BS')}
              className={`py-1.5 rounded-md font-bold text-[11px] cursor-pointer ${
                collectedCurrency === 'BS' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              Bs.
            </button>
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Monto cobrado ({collectedCurrency}) *
          </label>
          <input
            type="number"
            step="any"
            min="0"
            required
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={collectedCurrency === 'BS' ? 'Ej. 2500' : 'Ej. 40'}
            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Tasa de referencia</label>
          <div className="flex items-center gap-1">
            <select
              value={rateType}
              onChange={(e) => handleRateTypeChange(e.target.value as 'BCV' | 'USDT' | 'MANUAL')}
              className="w-20 p-2 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold"
            >
              <option value="BCV">BCV</option>
              <option value="USDT">USDT</option>
              <option value="MANUAL">Manual</option>
            </select>
            <input
              type="number"
              step="any"
              min="0.01"
              value={rateInput}
              onChange={(e) => {
                setRateType('MANUAL');
                setRateInput(e.target.value);
              }}
              className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs min-w-0"
            />
          </div>
        </div>
      </div>

      {/* Commission rule */}
      <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-slate-800">Comisión del técnico en esta orden</span>
          <div className="inline-flex bg-slate-100 rounded-md p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setCommissionMode('PERCENT')}
              className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                commissionMode === 'PERCENT' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Porcentaje %
            </button>
            <button
              type="button"
              onClick={() => setCommissionMode('FIXED')}
              className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                commissionMode === 'FIXED' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Monto fijo $
            </button>
          </div>
        </div>

        {commissionMode === 'PERCENT' ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Base comisionable USD (mano de obra / orden)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={commissionBaseInput}
                onChange={(e) => setCommissionBaseInput(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                % Comisión del técnico
              </label>
              <input
                type="number"
                step="any"
                min="0"
                max="100"
                value={commissionRateInput}
                onChange={(e) => setCommissionRateInput(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Monto fijo de comisión en USD
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={commissionFixedInput}
              onChange={(e) => setCommissionFixedInput(e.target.value)}
              placeholder="Ej. 10.00"
              className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
            />
          </div>
        )}
      </div>

      {/* Live Calculation Preview */}
      <div className="bg-slate-900 text-white rounded-xl p-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Monto cobrado convertido a USD:</span>
          <span className="font-mono font-bold text-white">
            {formatUSD(preview.collectedAmountUSD)}
            {collectedCurrency === 'BS' && (parseFloat(amountInput) || 0) > 0 && (
              <span className="text-slate-400 font-normal"> ({formatBs(parseFloat(amountInput) || 0)})</span>
            )}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <span>Comisión del técnico (compensada en cruce):</span>
          <span className="font-mono font-bold text-amber-300">
            -{formatUSD(preview.commissionAmountUSD)}
          </span>
        </div>
        <div className="pt-1.5 border-t border-slate-700 flex items-center justify-between">
          <span className="text-xs font-bold">Deuda neta del técnico (USD):</span>
          <span className="text-lg font-bold font-mono text-emerald-400">
            {formatUSD(preview.netDebtUSD)}
          </span>
        </div>
        {preview.technicianCreditUSD > 0 && (
          <p className="text-[11px] text-amber-300 pt-1">
            La comisión supera lo cobrado: deuda = $0.00 y queda un saldo pendiente de comisión a favor del técnico de{' '}
            <strong>{formatUSD(preview.technicianCreditUSD)}</strong>.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Referencia / Orden</label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Notas (opcional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Cliente le pagó en efectivo al mecánico"
            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>
      </div>

      {!editingPayment && (
        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={markAsFullPayment}
            onChange={(e) => setMarkAsFullPayment(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-slate-900"
          />
          <span>Marcar la orden como pagada/conciliada en su totalidad</span>
        </label>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
        >
          {editingPayment ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Guardar Cambios</span>
            </>
          ) : (
            <>
              <UserCheck className="w-4 h-4 text-amber-400" />
              <span>Registrar Cobro por Técnico</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
