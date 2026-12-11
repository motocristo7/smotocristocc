import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Sale,
  PaymentMethod,
  PagoMovilAccountOption,
  PaymentCurrencyMode,
  CustomerGeneralPaymentResult,
} from '../../types';
import { formatUSD, formatBs } from '../../utils/whatsapp';
import {
  fetchBcvRateForDate,
  formatYmdToVeDisplay,
  getVenezuelaTodayYmd,
} from '../../services/bcvService';
import {
  DollarSign,
  Banknote,
  X,
  CheckCircle2,
  MessageSquare,
  Building2,
  ArrowLeftRight,
  AlertCircle,
  Layers,
  Clock,
  Calendar,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';

interface RecordCustomerGeneralPaymentModalProps {
  customerName: string;
  customerPhone: string;
  customerDocument?: string;
  pendingSales: Sale[];
  onClose: () => void;
  onSuccess?: (result: CustomerGeneralPaymentResult, sendWhatsApp: boolean) => void;
}

const isBsMethod = (method: PaymentMethod): boolean =>
  method === 'Pago Móvil' ||
  method === 'Efectivo Bs' ||
  method === 'Punto de Venta (Bs)' ||
  method === 'Transferencia Bancaria Bs';

export const RecordCustomerGeneralPaymentModal: React.FC<
  RecordCustomerGeneralPaymentModalProps
> = ({
  customerName,
  customerPhone,
  customerDocument,
  pendingSales,
  onClose,
  onSuccess,
}) => {
  const { settings, sales, recordCustomerGeneralPayment } = useApp();
  const defaultRate = settings.bcvRate > 0 ? settings.bcvRate : 1;
  const todayYmd = getVenezuelaTodayYmd();

  const [paymentDate, setPaymentDate] = useState<string>(todayYmd);
  const [rateInput, setRateInput] = useState<string>(() => defaultRate.toFixed(2));
  const [isLoadingRate, setIsLoadingRate] = useState(false);
  const [rateMeta, setRateMeta] = useState<{
    effectiveDate: string;
    isExactDate: boolean;
    source: string;
    isManual: boolean;
    autoRate: number;
    error?: string;
  }>({
    effectiveDate: todayYmd,
    isExactDate: true,
    source: 'Tasa BCV oficial vigente hoy',
    isManual: false,
    autoRate: defaultRate,
  });

  const parsedRateInput = parseFloat(rateInput);
  const rate =
    Number.isFinite(parsedRateInput) && parsedRateInput > 0
      ? Math.round(parsedRateInput * 100) / 100
      : defaultRate;

  // Sort oldest invoice first (FIFO)
  const oldestFirstSales = useMemo(() => {
    return [...pendingSales]
      .filter((s) => Math.max(0, s.total - (s.creditPaidAmount || 0)) > 0.01)
      .sort((a, b) => {
        const timeA = new Date(a.createdAt || 0).getTime();
        const timeB = new Date(b.createdAt || 0).getTime();
        if (timeA !== timeB) return timeA - timeB;
        return (a.invoiceNumber || '').localeCompare(b.invoiceNumber || '');
      });
  }, [pendingSales]);

  const totalPendingUSD = useMemo(() => {
    const sumCents = oldestFirstSales.reduce(
      (acc, s) => acc + Math.max(0, Math.round((s.total - (s.creditPaidAmount || 0)) * 100)),
      0
    );
    return sumCents / 100;
  }, [oldestFirstSales]);

  const totalPendingBs = Math.round(totalPendingUSD * rate * 100) / 100;

  const [currencyMode, setCurrencyMode] = useState<PaymentCurrencyMode>('USD');
  const [amountUSDInput, setAmountUSDInput] = useState<string>('');
  const [amountBsInput, setAmountBsInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Dólares Efectivo (USD)');
  const [pagoMovilAccount, setPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [sendWhatsAppOnPayment, setSendWhatsAppOnPayment] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const latestAmountStateRef = useRef({ currencyMode, amountBsInput, amountUSDInput });
  latestAmountStateRef.current = { currencyMode, amountBsInput, amountUSDInput };

  const syncAmountsForNewRate = (nextRate: number) => {
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    const { currencyMode: curMode, amountBsInput: curBs, amountUSDInput: curUsd } =
      latestAmountStateRef.current;
    if (curMode === 'BS') {
      const bsVal = parseFloat(curBs);
      if (Number.isFinite(bsVal) && bsVal > 0) {
        setAmountUSDInput((Math.round((bsVal / nextRate) * 100) / 100).toFixed(2));
      }
    } else {
      const usdVal = parseFloat(curUsd);
      if (Number.isFinite(usdVal) && usdVal > 0) {
        setAmountBsInput((Math.round(usdVal * nextRate * 100) / 100).toFixed(2));
      }
    }
  };

  // Consultar automáticamente la tasa oficial BCV correspondiente a la fecha seleccionada
  useEffect(() => {
    let cancelled = false;
    setIsLoadingRate(true);

    fetchBcvRateForDate(paymentDate, {
      currentLiveRate: defaultRate,
      localSales: sales,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.rate > 0) {
          setRateInput(res.rate.toFixed(2));
          setRateMeta({
            effectiveDate: res.effectiveDate,
            isExactDate: res.isExactDate,
            source: res.source,
            isManual: false,
            autoRate: res.rate,
          });
          syncAmountsForNewRate(res.rate);
        } else {
          setRateInput(defaultRate.toFixed(2));
          setRateMeta({
            effectiveDate: paymentDate,
            isExactDate: false,
            source: res.source || 'Tasa actual del sistema',
            isManual: false,
            autoRate: defaultRate,
            error: res.error,
          });
          syncAmountsForNewRate(defaultRate);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRate(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentDate, defaultRate]);

  const handleManualRateChange = (rawVal: string) => {
    setFormError(null);
    setRateInput(rawVal);
    const parsed = parseFloat(rawVal);
    setRateMeta((prev) => ({ ...prev, isManual: true, error: undefined }));
    if (Number.isFinite(parsed) && parsed > 0) {
      syncAmountsForNewRate(Math.round(parsed * 100) / 100);
    }
  };

  const handleRestoreAutoRate = () => {
    if (rateMeta.autoRate > 0) {
      setFormError(null);
      setRateInput(rateMeta.autoRate.toFixed(2));
      setRateMeta((prev) => ({ ...prev, isManual: false }));
      syncAmountsForNewRate(rateMeta.autoRate);
    }
  };

  const handleSelectCurrencyMode = (nextMode: PaymentCurrencyMode) => {
    setCurrencyMode(nextMode);
    setFormError(null);
    if (nextMode === 'BS' && !isBsMethod(paymentMethod)) {
      setPaymentMethod('Pago Móvil');
    } else if (nextMode === 'USD' && isBsMethod(paymentMethod)) {
      setPaymentMethod('Dólares Efectivo (USD)');
    }
  };

  const handleChangeBs = (rawVal: string) => {
    setFormError(null);
    setAmountBsInput(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setAmountUSDInput('');
      return;
    }
    const equivUsd = rate > 0 ? Math.round((parsed / rate) * 100) / 100 : 0;
    setAmountUSDInput(equivUsd.toFixed(2));
  };

  const handleChangeUSD = (rawVal: string) => {
    setFormError(null);
    setAmountUSDInput(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setAmountBsInput('');
      return;
    }
    const equivBs = Math.round(parsed * rate * 100) / 100;
    setAmountBsInput(equivBs.toFixed(2));
  };

  const handleFillFraction = (fraction: number) => {
    setFormError(null);
    const targetUsd = Math.round(totalPendingUSD * fraction * 100) / 100;
    const targetBs = Math.round(targetUsd * rate * 100) / 100;
    setAmountUSDInput(targetUsd.toFixed(2));
    setAmountBsInput(targetBs.toFixed(2));
  };

  const parsedUSD = parseFloat(amountUSDInput);
  const parsedBs = parseFloat(amountBsInput);
  const effectiveUSD =
    !Number.isNaN(parsedUSD) && parsedUSD > 0
      ? Math.round(parsedUSD * 100) / 100
      : !Number.isNaN(parsedBs) && parsedBs > 0 && rate > 0
        ? Math.round((parsedBs / rate) * 100) / 100
        : 0;
  const effectiveBs =
    currencyMode === 'BS' && !Number.isNaN(parsedBs) && parsedBs > 0
      ? Math.round(parsedBs * 100) / 100
      : Math.round(effectiveUSD * rate * 100) / 100;

  // Live FIFO preview simulation across oldest invoices first
  const fifoPreview = useMemo(() => {
    const totalCents = Math.round(totalPendingUSD * 100);
    let remainingCents =
      Math.abs(totalPendingUSD - effectiveUSD) <= 0.02 && effectiveUSD > 0
        ? totalCents
        : Math.min(Math.round(effectiveUSD * 100), totalCents);

    let fullCount = 0;
    let partialCount = 0;

    const rows = oldestFirstSales.map((sale) => {
      const pendingCents = Math.max(
        0,
        Math.round((sale.total - (sale.creditPaidAmount || 0)) * 100)
      );
      const applyCents = Math.min(remainingCents, pendingCents);
      remainingCents -= applyCents;
      const afterCents = Math.max(0, pendingCents - applyCents);
      const paidFull = applyCents > 0 && afterCents <= 2;
      const isPartial = applyCents > 0 && !paidFull;

      if (paidFull) fullCount++;
      if (isPartial) partialCount++;

      return {
        sale,
        pendingUSD: pendingCents / 100,
        applyUSD: applyCents / 100,
        afterUSD: paidFull ? 0 : afterCents / 100,
        paidFull,
        isPartial,
      };
    });

    const newTotalRemainingUSD = Math.max(
      0,
      Math.round((totalPendingUSD - Math.min(effectiveUSD, totalPendingUSD)) * 100) / 100
    );

    return {
      rows,
      fullCount,
      partialCount,
      newTotalRemainingUSD: newTotalRemainingUSD <= 0.02 && effectiveUSD > 0 ? 0 : newTotalRemainingUSD,
    };
  }, [oldestFirstSales, effectiveUSD, totalPendingUSD]);

  const treasuryDestLabel =
    paymentMethod === 'Pago Móvil'
      ? pagoMovilAccount === 'PROVINCIAL'
        ? 'Provincial (Bs)'
        : pagoMovilAccount === 'BANESCO_SMCC'
          ? 'SMCC Banesco (4333)'
          : 'Banesco Personal (Bs)'
      : paymentMethod === 'Efectivo Bs'
        ? 'Caja Efectivo Bs'
        : paymentMethod === 'Punto de Venta (Bs)' || paymentMethod === 'Transferencia Bancaria Bs'
          ? 'SMCC Banesco (4333)'
          : paymentMethod === 'Binance Pay (USDT)'
            ? 'Billetera USDT (Binance)'
            : 'Caja Efectivo USD ($)';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!paymentDate || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      setFormError('Selecciona una fecha válida para el abono.');
      return;
    }

    if (!Number.isFinite(parsedRateInput) || parsedRateInput <= 0) {
      setFormError('Ingresa una tasa BCV de referencia válida mayor a 0.');
      return;
    }

    if (oldestFirstSales.length === 0) {
      setFormError('Este cliente no tiene facturas pendientes para abonar.');
      return;
    }

    if (effectiveUSD <= 0) {
      setFormError('Ingresa un monto mayor a 0 en Divisas o Bolívares para aplicar el abono general.');
      return;
    }

    if (effectiveUSD > totalPendingUSD + 0.05) {
      setFormError(
        `El abono (${formatUSD(effectiveUSD)}) excede la deuda total acumulada del cliente de ${formatUSD(
          totalPendingUSD
        )} (${formatBs(totalPendingBs)}).`
      );
      return;
    }

    const finalUSD =
      Math.abs(totalPendingUSD - effectiveUSD) <= 0.02 ? totalPendingUSD : effectiveUSD;
    const finalBs =
      currencyMode === 'BS' && !Number.isNaN(parsedBs) && parsedBs > 0
        ? Math.round(parsedBs * 100) / 100
        : Math.round(finalUSD * rate * 100) / 100;

    const result = recordCustomerGeneralPayment(
      oldestFirstSales.map((s) => s.id),
      {
        amountUSD: finalUSD,
        amountBs: finalBs,
        currencyMode,
        paymentMethod,
        pagoMovilAccount: paymentMethod === 'Pago Móvil' ? pagoMovilAccount : undefined,
        reference: paymentRef.trim() || undefined,
        notes: paymentNotes.trim() || undefined,
        date: paymentDate,
        bcvRate: rate,
      }
    );

    if (!result) {
      setFormError('No se pudo aplicar el abono general. Verifica que existan saldos pendientes.');
      return;
    }

    if (onSuccess) {
      onSuccess(result, sendWhatsAppOnPayment);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-60 flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Abono General del Cliente (Más Viejas Primero)</h3>
              <span className="text-[11px] text-amber-300 font-mono">
                {customerName} · {oldestFirstSales.length} factura(s) · {formatYmdToVeDisplay(paymentDate)} · BCV: Bs. {rate.toFixed(2)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[84vh] overflow-y-auto">
          {/* Customer Consolidated Debt Summary */}
          <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 block">
                Cliente · Descuento Automático por Antigüedad (FIFO)
              </span>
              <p className="font-bold text-sm text-slate-950">{customerName}</p>
              <p className="text-[11px] text-amber-900/80 font-mono">
                {customerPhone}
                {customerDocument ? ` · ${customerDocument}` : ''} · {oldestFirstSales.length} factura(s) pendiente(s)
              </p>
            </div>
            <div className="text-left sm:text-right font-mono">
              <span className="text-[10px] uppercase font-bold text-amber-700 block">
                Deuda Total Acumulada
              </span>
              <span className="text-lg font-extrabold text-slate-950 block leading-tight">
                {formatUSD(totalPendingUSD)}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 block">
                {formatBs(totalPendingBs)}
              </span>
            </div>
          </div>

          {/* 1. Fecha del Abono y Tasa BCV Histórica de esa Fecha */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>1. Fecha del Abono y Tasa BCV de esa Fecha *</span>
              </label>
              {paymentDate !== todayYmd && (
                <button
                  type="button"
                  onClick={() => setPaymentDate(todayYmd)}
                  className="px-2 py-0.5 text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 rounded-md border border-slate-300 cursor-pointer"
                >
                  Usar fecha de hoy
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Fecha en que se hizo el abono *
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  max={todayYmd}
                  onChange={(e) => {
                    if (e.target.value) {
                      setFormError(null);
                      setPaymentDate(e.target.value);
                    }
                  }}
                  className="w-full p-2 rounded-xl border border-slate-300 bg-white font-mono font-bold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                  Tasa BCV de Referencia (Bs. / $) *
                </label>
                <div className="relative flex items-center">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={rateInput}
                    onChange={(e) => handleManualRateChange(e.target.value)}
                    disabled={isLoadingRate}
                    className="w-full p-2 pr-8 rounded-xl border border-slate-300 bg-white font-mono font-extrabold text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400/50 disabled:opacity-60"
                  />
                  {isLoadingRate && (
                    <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin absolute right-2.5" />
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap text-[10px]">
              {isLoadingRate ? (
                <span className="text-amber-700 font-semibold">
                  Consultando tasa oficial BCV del {formatYmdToVeDisplay(paymentDate)}...
                </span>
              ) : rateMeta.isManual ? (
                <span className="text-indigo-700 font-semibold">
                  Tasa editada manualmente (Bs. {rate.toFixed(2)})
                </span>
              ) : rateMeta.error ? (
                <span className="text-amber-700 font-semibold">{rateMeta.error}</span>
              ) : paymentDate === todayYmd ? (
                <span className="text-emerald-700 font-semibold">
                  ✓ Tasa oficial BCV vigente hoy ({formatYmdToVeDisplay(paymentDate)}): Bs. {rate.toFixed(2)}
                </span>
              ) : rateMeta.isExactDate ? (
                <span className="text-emerald-700 font-semibold">
                  ✓ Tasa oficial BCV del {formatYmdToVeDisplay(rateMeta.effectiveDate)}: Bs. {rate.toFixed(2)}
                </span>
              ) : (
                <span className="text-sky-800 font-semibold">
                  ✓ Tasa oficial BCV del {formatYmdToVeDisplay(rateMeta.effectiveDate)} (último día hábil previo al {formatYmdToVeDisplay(paymentDate)}): Bs. {rate.toFixed(2)}
                </span>
              )}

              {rateMeta.isManual && rateMeta.autoRate > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreAutoRate}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 hover:text-slate-950 underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar Bs. {rateMeta.autoRate.toFixed(2)}</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Currency Mode */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
              2. ¿En qué moneda se recibe este abono general? *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectCurrencyMode('USD')}
                className={`py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  currencyMode === 'USD'
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-emerald-900 hover:bg-emerald-50'
                }`}
              >
                <DollarSign className="w-4 h-4 shrink-0" />
                <span>$ Divisas (USD)</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectCurrencyMode('BS')}
                className={`py-2.5 px-3 rounded-xl border-2 text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  currencyMode === 'BS'
                    ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                    : 'bg-white border-slate-200 text-sky-900 hover:bg-sky-50'
                }`}
              >
                <Banknote className="w-4 h-4 shrink-0" />
                <span>Bs. Bolívares</span>
              </button>
            </div>
          </div>

          {/* 3. Amount Input + Quick Fill */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
                3. Monto del Abono General *
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleFillFraction(0.5)}
                  className="px-2.5 py-1 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md border border-slate-200 cursor-pointer"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() => handleFillFraction(1)}
                  className="px-2.5 py-1 text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-md border border-emerald-300 cursor-pointer"
                >
                  Saldar Toda la Deuda ({formatUSD(totalPendingUSD)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currencyMode === 'USD' ? (
                <>
                  <div>
                    <label className="block text-[10px] font-extrabold text-emerald-800 uppercase mb-1">
                      Monto en Divisas ($ USD) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={amountUSDInput}
                      onChange={(e) => handleChangeUSD(e.target.value)}
                      placeholder="Ej. 15.00"
                      className="w-full p-2.5 rounded-xl border-2 border-emerald-500 font-mono font-extrabold text-sm text-emerald-950 bg-emerald-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Equiv. en Bolívares (Bs. BCV)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={amountBsInput}
                      onChange={(e) => handleChangeBs(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-mono font-bold text-sm text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-extrabold text-sky-800 uppercase mb-1">
                      Monto en Bolívares (Bs.) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={amountBsInput}
                      onChange={(e) => handleChangeBs(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2.5 rounded-xl border-2 border-sky-400 font-mono font-extrabold text-sm text-sky-950 bg-sky-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/50"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Equiv. en Divisas ($ USD BCV)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={amountUSDInput}
                      onChange={(e) => handleChangeUSD(e.target.value)}
                      placeholder="0.00"
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-mono font-bold text-sm text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                </>
              )}
            </div>

            {effectiveUSD > 0 && (
              <div
                className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-[11px] ${
                  currencyMode === 'BS'
                    ? 'bg-sky-50 border-sky-200 text-sky-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                }`}
              >
                <span className="flex items-center gap-1.5 font-semibold">
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span>{currencyMode === 'BS' ? 'Recibes en Bs.:' : 'Recibes en Divisas:'}</span>
                </span>
                <span className="font-mono font-extrabold text-right">
                  {currencyMode === 'BS' ? (
                    <>
                      {formatBs(effectiveBs)}{' '}
                      <span className="font-semibold opacity-80">
                        (Equiv. {formatUSD(effectiveUSD)} BCV)
                      </span>
                    </>
                  ) : (
                    <>
                      {formatUSD(effectiveUSD)}{' '}
                      <span className="font-semibold opacity-80">
                        (Equiv. {formatBs(effectiveBs)} BCV)
                      </span>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* LIVE FIFO Distribution Preview */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Vista Previa del Descuento (Más Viejas Primero)</span>
              </span>
              {effectiveUSD > 0 && (
                <span className="text-[11px] font-bold text-emerald-700">
                  {fifoPreview.fullCount} liquidada(s) · {fifoPreview.partialCount} abono parcial
                </span>
              )}
            </div>

            <div className="max-h-52 overflow-y-auto divide-y divide-slate-200/80">
              {fifoPreview.rows.map((row, index) => (
                <div
                  key={row.sale.id}
                  className={`px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] transition-colors ${
                    row.paidFull
                      ? 'bg-emerald-50/80'
                      : row.isPartial
                        ? 'bg-amber-50/80'
                        : 'bg-white'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-slate-200 text-slate-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-slate-900">
                          {row.sale.invoiceNumber}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {new Date(row.sale.createdAt).toLocaleDateString('es-VE')}
                        </span>
                        {index === 0 && (
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950">
                            Más antigua
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 block">
                        Debe: <strong className="font-mono text-slate-700">{formatUSD(row.pendingUSD)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {row.applyUSD > 0 ? (
                      <>
                        <span className="font-mono font-extrabold text-emerald-700 block">
                          -{formatUSD(row.applyUSD)}
                        </span>
                        {row.paidFull ? (
                          <span className="inline-block text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                            Pagada 100%
                          </span>
                        ) : (
                          <span className="inline-block text-[10px] font-mono font-bold text-amber-800">
                            Queda {formatUSD(row.afterUSD)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium">Sin descuento</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer Total Remaining Bar */}
            <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between text-[11px]">
              <div>
                <span className="text-slate-300 font-medium block">
                  Deuda total restante del cliente tras este abono:
                </span>
                {effectiveUSD > 0 && fifoPreview.newTotalRemainingUSD <= 0.01 && (
                  <span className="text-[10px] font-bold text-emerald-400">
                    ✓ ¡Todas las facturas quedarán pagadas al 100%!
                  </span>
                )}
              </div>
              <div className="text-right font-mono font-bold">
                <span
                  className={
                    effectiveUSD > 0 && fifoPreview.newTotalRemainingUSD <= 0.01
                      ? 'text-emerald-400 text-sm'
                      : 'text-amber-400 text-sm'
                  }
                >
                  {formatUSD(fifoPreview.newTotalRemainingUSD)}
                </span>
                <span className="text-[10px] text-slate-300 block font-normal">
                  {formatBs(fifoPreview.newTotalRemainingUSD * rate)}
                </span>
              </div>
            </div>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* 4. Payment Method */}
          <div className="space-y-2">
            <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
              4. Método de Pago ({currencyMode === 'BS' ? 'Bolívares' : 'Divisas'}) *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                const nextM = e.target.value as PaymentMethod;
                setPaymentMethod(nextM);
                setCurrencyMode(isBsMethod(nextM) ? 'BS' : 'USD');
              }}
              className={`w-full p-2.5 rounded-xl border font-semibold text-slate-800 ${
                currencyMode === 'BS'
                  ? 'border-sky-300 bg-sky-50/50'
                  : 'border-emerald-300 bg-emerald-50/50'
              }`}
            >
              {currencyMode === 'BS' ? (
                <>
                  <option value="Pago Móvil">Pago Móvil (Bs.)</option>
                  <option value="Efectivo Bs">Efectivo en Bolívares (Bs.)</option>
                  <option value="Punto de Venta (Bs)">Punto de Venta (Bs.)</option>
                  <option value="Transferencia Bancaria Bs">Transferencia Bancaria (Bs.)</option>
                </>
              ) : (
                <>
                  <option value="Dólares Efectivo (USD)">Dólares Efectivo ($ USD)</option>
                  <option value="Binance Pay (USDT)">Binance Pay (USDT)</option>
                </>
              )}
            </select>

            {currencyMode === 'BS' && paymentMethod === 'Pago Móvil' && (
              <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-2">
                <label className="block text-[11px] font-bold text-blue-950">
                  ¿A qué cuenta cae el Pago Móvil? *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPagoMovilAccount('BANESCO_PERSONAL')}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      pagoMovilAccount === 'BANESCO_PERSONAL'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                    }`}
                  >
                    Banesco Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagoMovilAccount('PROVINCIAL')}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      pagoMovilAccount === 'PROVINCIAL'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                    }`}
                  >
                    Provincial
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagoMovilAccount('BANESCO_SMCC')}
                    className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      pagoMovilAccount === 'BANESCO_SMCC'
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                    }`}
                  >
                    SMCC Banesco (4333)
                  </button>
                </div>
              </div>
            )}

            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-[11px] text-slate-700">
              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                1 solo ingreso automático en Tesorería: <strong className="text-slate-900">{treasuryDestLabel}</strong>
              </span>
            </div>
          </div>

          {/* Reference & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                N° de Referencia (Opcional)
              </label>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Ej. 12948271"
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Notas / Observaciones
              </label>
              <input
                type="text"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Ej. Abono general recibido en tienda"
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={sendWhatsAppOnPayment}
              onChange={(e) => setSendWhatsAppOnPayment(e.target.checked)}
              className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer w-4 h-4"
            />
            <span className="text-[11px] font-semibold text-emerald-950 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Enviar comprobante consolidado del abono y facturas descontadas por WhatsApp</span>
            </span>
          </label>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {sendWhatsAppOnPayment ? 'Aplicar Abono General y Notificar' : 'Aplicar Abono General'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
