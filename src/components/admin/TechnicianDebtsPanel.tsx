import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  PagoMovilAccountOption,
  PaymentMethod,
  TechnicianDirectCollectionStatus,
} from '../../types';
import {
  extractWorkshopTechnicianDebts,
  getDebtStatusLabel,
  getPaymentConceptLabel,
  summarizeDebtsByTechnician,
  WorkshopTechnicianDebtRow,
} from '../../utils/technicianDirectCollection';
import { formatShortDateVE, getWeekRangeMondaySunday } from '../../utils/payrollAttendance';
import { getLocalTodayISO } from '../../utils/taskNotifications';
import { formatBs, formatUSD } from '../../utils/whatsapp';
import { TechnicianDirectCollectionForm } from './TechnicianDirectCollectionForm';
import {
  Search,
  Wallet,
  CalendarClock,
  RotateCcw,
  Edit3,
  X,
  AlertCircle,
  CheckCircle2,
  Wrench,
} from 'lucide-react';

interface TechnicianDebtsPanelProps {
  onToast: (message: string) => void;
}

const REPAYMENT_METHODS: PaymentMethod[] = [
  'Dólares Efectivo (USD)',
  'Efectivo Bs',
  'Pago Móvil',
  'Transferencia Bancaria Bs',
  'Binance Pay (USDT)',
];

const isBsMethod = (m: PaymentMethod) =>
  m === 'Efectivo Bs' || m === 'Pago Móvil' || m === 'Transferencia Bancaria Bs';

export const TechnicianDebtsPanel: React.FC<TechnicianDebtsPanelProps> = ({ onToast }) => {
  const {
    serviceOrders,
    technicians,
    treasuryAccounts,
    settings,
    recordTechnicianDebtRepayment,
    sendTechnicianDebtToWeeklyPayroll,
    reverseTechnicianDirectCollection,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const usdtRate = settings.usdtRate || bcvRate;

  const [techFilter, setTechFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TechnicianDirectCollectionStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [repayRow, setRepayRow] = useState<WorkshopTechnicianDebtRow | null>(null);
  const [repayCurrency, setRepayCurrency] = useState<'USD' | 'BS'>('USD');
  const [repayAmount, setRepayAmount] = useState('');
  const [repayRateType, setRepayRateType] = useState<'BCV' | 'USDT' | 'MANUAL'>('BCV');
  const [repayRate, setRepayRate] = useState(bcvRate.toFixed(2));
  const [repayMethod, setRepayMethod] = useState<PaymentMethod>('Dólares Efectivo (USD)');
  const [repayPagoMovilAccount, setRepayPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [repayAccountId, setRepayAccountId] = useState('');
  const [repayDate, setRepayDate] = useState(getLocalTodayISO());
  const [repayRef, setRepayRef] = useState('');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);

  const [payrollRow, setPayrollRow] = useState<WorkshopTechnicianDebtRow | null>(null);
  const [payrollWeekAnchor, setPayrollWeekAnchor] = useState(getLocalTodayISO());

  const [editRow, setEditRow] = useState<WorkshopTechnicianDebtRow | null>(null);

  const [reverseRow, setReverseRow] = useState<WorkshopTechnicianDebtRow | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);

  const allRows = useMemo(
    () => extractWorkshopTechnicianDebts(serviceOrders, { includeReversed: true }),
    [serviceOrders]
  );

  const summaries = useMemo(() => summarizeDebtsByTechnician(allRows), [allRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      if (techFilter !== 'ALL' && row.dc.technicianId !== techFilter) return false;
      if (statusFilter !== 'ALL' && row.dc.status !== statusFilter) return false;
      if (q) {
        const hay = `${row.order.orderNumber} ${row.order.customerName} ${row.dc.technicianName} ${row.dc.reference || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, techFilter, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        pendingUSD: acc.pendingUSD + s.totalPendingUSD,
        paidUSD: acc.paidUSD + s.totalPaidUSD,
        deductedUSD: acc.deductedUSD + s.totalWeeklyDeductedUSD,
        creditUSD: acc.creditUSD + s.totalCreditUSD,
      }),
      { pendingUSD: 0, paidUSD: 0, deductedUSD: 0, creditUSD: 0 }
    );
  }, [summaries]);

  const openRepayModal = (row: WorkshopTechnicianDebtRow) => {
    setRepayRow(row);
    setRepayCurrency('USD');
    setRepayAmount(row.dc.remainingDebtUSD.toFixed(2));
    setRepayRateType('BCV');
    setRepayRate(bcvRate.toFixed(2));
    setRepayMethod('Dólares Efectivo (USD)');
    setRepayAccountId(treasuryAccounts[0]?.id || '');
    setRepayDate(getLocalTodayISO());
    setRepayRef(row.order.orderNumber);
    setRepayNotes('');
    setRepayError(null);
  };

  const handleConfirmRepay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayRow) return;
    setRepayError(null);
    const res = recordTechnicianDebtRepayment(repayRow.order.id, repayRow.payment.id, {
      date: repayDate,
      currency: repayCurrency,
      amountNative: parseFloat(repayAmount) || 0,
      rateType: repayRateType,
      rateUsed: parseFloat(repayRate) || bcvRate,
      paymentMethod: repayMethod,
      pagoMovilAccount: repayMethod === 'Pago Móvil' ? repayPagoMovilAccount : undefined,
      explicitAccountId: repayAccountId || undefined,
      reference: repayRef,
      notes: repayNotes,
    });
    if (!res.success) {
      setRepayError(res.error || 'No se pudo registrar el abono.');
      return;
    }
    setRepayRow(null);
    onToast(`Abono registrado en Tesorería para la orden #${repayRow.order.orderNumber}.`);
  };

  const handleConfirmSendToPayroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payrollRow) return;
    const week = getWeekRangeMondaySunday(payrollWeekAnchor);
    const res = sendTechnicianDebtToWeeklyPayroll(
      payrollRow.order.id,
      payrollRow.payment.id,
      week.weekStart
    );
    if (!res.success) {
      onToast(res.error || 'No se pudo enviar a descuento semanal.');
      return;
    }
    setPayrollRow(null);
    onToast(
      `Deuda de ${payrollRow.dc.technicianName} (${formatUSD(payrollRow.dc.remainingDebtUSD)}) enviada a Pago Semanal (${week.label}).`
    );
  };

  const handleConfirmReverse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseRow) return;
    setReverseError(null);
    const res = reverseTechnicianDirectCollection(
      reverseRow.order.id,
      reverseRow.payment.id,
      reverseReason
    );
    if (!res.success) {
      setReverseError(res.error || 'No se pudo reversar.');
      return;
    }
    setReverseRow(null);
    setReverseReason('');
    onToast(`Cobro directo de orden #${reverseRow.order.orderNumber} reversado.`);
  };

  const repayPreviewUSD = useMemo(() => {
    const val = parseFloat(repayAmount) || 0;
    const r = Math.max(0.0001, parseFloat(repayRate) || bcvRate);
    return repayCurrency === 'BS' ? val / r : val;
  }, [repayAmount, repayCurrency, repayRate, bcvRate]);

  const statusClass = (status: TechnicianDirectCollectionStatus) => {
    switch (status) {
      case 'PENDIENTE':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'PARCIAL':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'EN_DESCUENTO_SEMANAL':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'ABONADO':
      case 'DESCONTADO':
      case 'COMPENSADO':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'REVERSADO':
      default:
        return 'bg-slate-100 text-slate-500 border-slate-200 line-through';
    }
  };

  return (
    <div className="space-y-4">
      {/* Global KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Deuda Pendiente (USD)
          </p>
          <p className="text-xl font-bold text-rose-700 font-mono tabular-nums mt-1">
            {formatUSD(totals.pendingUSD)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {formatBs(totals.pendingUSD * bcvRate)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Abonado / Entregado
          </p>
          <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {formatUSD(totals.paidUSD)}
          </p>
          <p className="text-[11px] text-slate-500">Ingresado en Tesorería</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Descontado en Nómina
          </p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatUSD(totals.deductedUSD)}
          </p>
          <p className="text-[11px] text-slate-500">Cruces semanales liquidados</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Comisión a Favor Técnico
          </p>
          <p className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            {formatUSD(totals.creditUSD)}
          </p>
          <p className="text-[11px] text-slate-500">Cuando comisión &gt; cobro</p>
        </div>
      </div>

      {/* Summary by Technician */}
      {summaries.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {summaries.map((s) => (
            <button
              key={s.technicianId}
              type="button"
              onClick={() =>
                setTechFilter((prev) => (prev === s.technicianId ? 'ALL' : s.technicianId))
              }
              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                techFilter === s.technicianId
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold truncate">{s.technicianName}</p>
                <span
                  className={`text-xs font-bold font-mono tabular-nums ${
                    techFilter === s.technicianId ? 'text-amber-300' : 'text-rose-700'
                  }`}
                >
                  {formatUSD(s.totalPendingUSD)}
                </span>
              </div>
              <div
                className={`mt-2 pt-2 border-t grid grid-cols-3 gap-1 text-[10px] font-mono tabular-nums ${
                  techFilter === s.technicianId
                    ? 'border-slate-700 text-slate-300'
                    : 'border-slate-100 text-slate-500'
                }`}
              >
                <div>
                  <span className="font-sans block">Pendiente</span>
                  <strong>{formatUSD(s.totalPendingUSD)}</strong>
                </div>
                <div>
                  <span className="font-sans block">Abonado</span>
                  <strong>{formatUSD(s.totalPaidUSD)}</strong>
                </div>
                <div>
                  <span className="font-sans block">Descontado</span>
                  <strong>{formatUSD(s.totalWeeklyDeductedUSD)}</strong>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por orden, cliente o técnico..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={techFilter}
          onChange={(e) => setTechFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
        >
          <option value="ALL">Todos los técnicos</option>
          {technicians.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL' | TechnicianDirectCollectionStatus)
          }
          className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-medium"
        >
          <option value="ALL">Todos los estados</option>
          <option value="PENDIENTE">Pendientes</option>
          <option value="PARCIAL">Abono parcial</option>
          <option value="EN_DESCUENTO_SEMANAL">En descuento semanal</option>
          <option value="ABONADO">Abonados</option>
          <option value="DESCONTADO">Descontados en nómina</option>
          <option value="COMPENSADO">Compensados</option>
          <option value="REVERSADO">Reversados</option>
        </select>
      </div>

      {/* Detailed Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">
              No hay deudas por cobros de taller registradas
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Cuando cobres una orden de Mecánica o Tapicería con la opción &ldquo;Cobrado por técnico (deuda en USD)&rdquo;, aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Orden / Técnico</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4 text-right">Cobrado USD</th>
                  <th className="py-3 px-4 text-right">Comisión USD</th>
                  <th className="py-3 px-4 text-right">Deuda Neta USD</th>
                  <th className="py-3 px-4 text-right">Pendiente</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((row) => {
                  const { order, dc } = row;
                  const canAct = dc.status !== 'REVERSADO' && dc.remainingDebtUSD > 0.009;
                  return (
                    <tr key={`${order.id}-${row.payment.id}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatShortDateVE(dc.collectionDate)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 font-mono">#{order.orderNumber}</p>
                        <p className="text-[11px] text-slate-500">{dc.technicianName}</p>
                        {dc.paymentConcept && (
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                              dc.paymentConcept === 'REPUESTOS'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {getPaymentConceptLabel(dc.paymentConcept)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <p className="font-semibold truncate max-w-[160px]">{order.customerName}</p>
                        <p className="text-[11px] text-slate-400">
                          {dc.collectedCurrency === 'BS'
                            ? `${formatBs(dc.collectedAmountNative)} (${dc.rateType} ${dc.rateApplied.toFixed(2)})`
                            : `USD directo`}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                        {formatUSD(dc.collectedAmountUSD)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                        {formatUSD(dc.commissionAmountUSD)}
                        {dc.technicianCreditUSD > 0 && (
                          <span className="block text-[10px] font-sans text-emerald-700">
                            +{formatUSD(dc.technicianCreditUSD)} a favor
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                        {formatUSD(dc.netDebtUSD)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-rose-700">
                        {dc.status === 'REVERSADO' ? '—' : formatUSD(dc.remainingDebtUSD)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border whitespace-nowrap ${statusClass(dc.status)}`}
                        >
                          {getDebtStatusLabel(dc.status)}
                        </span>
                        {dc.sentToWeeklyPayrollWeekStart && dc.status === 'EN_DESCUENTO_SEMANAL' && (
                          <p className="text-[10px] text-blue-700 font-mono mt-0.5">
                            Sem. {formatShortDateVE(dc.sentToWeeklyPayrollWeekStart)}
                          </p>
                        )}
                        {dc.reversedReason && (
                          <p className="text-[10px] text-slate-500 italic mt-0.5 max-w-[160px] truncate">
                            {dc.reversedReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {canAct && (
                            <>
                              <button
                                type="button"
                                onClick={() => openRepayModal(row)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded flex items-center gap-1 cursor-pointer"
                                title="Registrar abono o entrega a Tesorería"
                              >
                                <Wallet className="w-3 h-3" />
                                <span>Abonar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayrollRow(row);
                                  setPayrollWeekAnchor(
                                    dc.sentToWeeklyPayrollWeekStart || getLocalTodayISO()
                                  );
                                }}
                                className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded flex items-center gap-1 cursor-pointer"
                                title="Enviar a descuento semanal"
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>A Nómina</span>
                              </button>
                            </>
                          )}
                          {dc.status !== 'REVERSADO' && (
                            <button
                              type="button"
                              onClick={() => setEditRow(row)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                              title="Editar cobro o comisión"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {dc.status !== 'REVERSADO' &&
                            (dc.paidToBusinessUSD || 0) <= 0.009 &&
                            (dc.weeklyDeductedUSD || 0) <= 0.009 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReverseRow(row);
                                  setReverseReason('');
                                  setReverseError(null);
                                }}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                title="Reversar registro"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Registrar abono / entrega a Tesorería */}
      {repayRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Registrar Abono / Entrega</h3>
                <p className="text-[11px] text-slate-500">
                  {repayRow.dc.technicianName} · Orden #{repayRow.order.orderNumber} · Pendiente:{' '}
                  <strong>{formatUSD(repayRow.dc.remainingDebtUSD)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepayRow(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRepay} className="p-5 space-y-3 text-xs">
              {repayError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{repayError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Moneda</label>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRepayCurrency('USD');
                        setRepayAmount(repayRow.dc.remainingDebtUSD.toFixed(2));
                        if (isBsMethod(repayMethod)) setRepayMethod('Dólares Efectivo (USD)');
                      }}
                      className={`py-1.5 rounded font-bold text-[11px] cursor-pointer ${
                        repayCurrency === 'USD' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      USD ($)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRepayCurrency('BS');
                        const r = parseFloat(repayRate) || bcvRate;
                        setRepayAmount((repayRow.dc.remainingDebtUSD * r).toFixed(2));
                        if (!isBsMethod(repayMethod)) setRepayMethod('Pago Móvil');
                      }}
                      className={`py-1.5 rounded font-bold text-[11px] cursor-pointer ${
                        repayCurrency === 'BS' ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      Bs.
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    required
                    value={repayDate}
                    onChange={(e) => setRepayDate(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Monto ({repayCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={repayAmount}
                    onChange={(e) => setRepayAmount(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 font-mono font-bold text-sm"
                  />
                  <span className="text-[10px] font-mono text-emerald-700 block mt-0.5">
                    Descuenta de deuda: {formatUSD(Math.min(repayRow.dc.remainingDebtUSD, repayPreviewUSD))}
                  </span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tasa del día</label>
                  <div className="flex gap-1">
                    <select
                      value={repayRateType}
                      onChange={(e) => {
                        const t = e.target.value as 'BCV' | 'USDT' | 'MANUAL';
                        setRepayRateType(t);
                        if (t === 'BCV') setRepayRate(bcvRate.toFixed(2));
                        if (t === 'USDT') setRepayRate(usdtRate.toFixed(2));
                      }}
                      className="w-16 p-2 rounded-lg border border-slate-300 text-[11px]"
                    >
                      <option value="BCV">BCV</option>
                      <option value="USDT">USDT</option>
                      <option value="MANUAL">Man.</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={repayRate}
                      onChange={(e) => {
                        setRepayRateType('MANUAL');
                        setRepayRate(e.target.value);
                      }}
                      className="w-full p-2 rounded-lg border border-slate-300 font-mono min-w-0"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Método de entrega</label>
                  <select
                    value={repayMethod}
                    onChange={(e) => setRepayMethod(e.target.value as PaymentMethod)}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {REPAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cuenta Tesorería</label>
                  <select
                    value={repayAccountId}
                    onChange={(e) => setRepayAccountId(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">Automática según método</option>
                    {treasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {repayMethod === 'Pago Móvil' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cuenta Pago Móvil</label>
                  <select
                    value={repayPagoMovilAccount}
                    onChange={(e) => setRepayPagoMovilAccount(e.target.value as PagoMovilAccountOption)}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="BANESCO_PERSONAL">Banesco Personal</option>
                    <option value="PROVINCIAL">Provincial</option>
                    <option value="BANESCO_SMCC">SMCC Banesco (4333)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={repayRef}
                  onChange={(e) => setRepayRef(e.target.value)}
                  placeholder="Referencia"
                  className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                />
                <input
                  type="text"
                  value={repayNotes}
                  onChange={(e) => setRepayNotes(e.target.value)}
                  placeholder="Nota (opcional)"
                  className="w-full p-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRepayRow(null)}
                  className="px-3.5 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Ingresar a Tesorería</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Enviar a descuento semanal */}
      {payrollRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Enviar a Descuento Semanal</h3>
              <button
                type="button"
                onClick={() => setPayrollRow(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmSendToPayroll} className="p-5 space-y-3 text-xs">
              <p className="text-slate-700">
                La deuda pendiente de <strong>{formatUSD(payrollRow.dc.remainingDebtUSD)}</strong> de{' '}
                <strong>{payrollRow.dc.technicianName}</strong> (orden #{payrollRow.order.orderNumber}) se incluirá por separado en el Pago Semanal elegido.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Elige cualquier día de la semana de pago
                </label>
                <input
                  type="date"
                  required
                  value={payrollWeekAnchor}
                  onChange={(e) => setPayrollWeekAnchor(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-300 font-mono"
                />
                <p className="text-[11px] text-blue-700 font-mono mt-1">
                  Semana: {getWeekRangeMondaySunday(payrollWeekAnchor).label}
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayrollRow(null)}
                  className="px-3.5 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Enviar a Pago Semanal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar cobro directo */}
      {editRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Editar Cobro por Técnico — #{editRow.order.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <TechnicianDirectCollectionForm
                order={editRow.order}
                editingPayment={editRow.payment}
                onCancel={() => setEditRow(null)}
                onSuccess={(msg) => {
                  setEditRow(null);
                  onToast(msg);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reversar con motivo */}
      {reverseRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-rose-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-900">Reversar Cobro por Técnico</h3>
              <button
                type="button"
                onClick={() => setReverseRow(null)}
                className="text-rose-500 hover:text-rose-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReverse} className="p-5 space-y-3 text-xs">
              {reverseError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                  {reverseError}
                </div>
              )}
              <p className="text-slate-700">
                Se reversará la deuda de <strong>{formatUSD(reverseRow.dc.netDebtUSD)}</strong> de{' '}
                <strong>{reverseRow.dc.technicianName}</strong> (orden #{reverseRow.order.orderNumber}) y la compensación de su comisión.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Motivo del reverso *</label>
                <input
                  type="text"
                  required
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="Ej. Error en monto, el cliente pagó por punto..."
                  className="w-full p-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReverseRow(null)}
                  className="px-3.5 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Reverso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
