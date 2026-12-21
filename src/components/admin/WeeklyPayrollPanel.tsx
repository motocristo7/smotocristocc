import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  AppUser,
  ExpensePaymentCurrency,
  ExpensePaymentMethod,
} from '../../types';
import {
  buildWeeklyWorkerPayrollSummary,
  formatShortDateVE,
  formatWeeklyPayrollReportText,
  getPayrollTag,
  getWeekRangeMondaySunday,
  shiftWeekISO,
  WeeklyWorkerPayrollSummary,
} from '../../utils/payrollAttendance';
import { formatTime12h } from '../../utils/staffAnalytics';
import { getLocalTodayISO } from '../../utils/taskNotifications';
import { buildWhatsAppSendUrl, formatBs, formatUSD } from '../../utils/whatsapp';
import {
  ChevronLeft,
  ChevronRight,
  Wallet,
  Clock,
  Receipt,
  CheckCircle2,
  MessageSquare,
  Copy,
  Check,
  AlertTriangle,
  Settings2,
  Send,
  ShieldCheck,
} from 'lucide-react';

interface WeeklyPayrollPanelProps {
  employees: AppUser[];
  onEditWorkerSalary: (user: AppUser) => void;
  onToast: (message: string) => void;
}

const PAYMENT_OPTIONS: Array<{
  label: string;
  currencyType: ExpensePaymentCurrency;
  method: ExpensePaymentMethod;
  channel?: 'PAGO_MOVIL' | 'TRANSFERENCIA';
}> = [
  {
    label: 'Efectivo en Dólares ($)',
    currencyType: 'EFECTIVO_USD',
    method: 'Efectivo en Dólares ($)',
  },
  {
    label: 'Efectivo Bs',
    currencyType: 'EFECTIVO_BS',
    method: 'Efectivo Bs',
  },
  {
    label: 'Pago Móvil (Bs)',
    currencyType: 'BS',
    method: 'Pago Móvil',
    channel: 'PAGO_MOVIL',
  },
  {
    label: 'Transferencia Bancaria (Bs)',
    currencyType: 'BS',
    method: 'Transferencia Bancaria Bs',
    channel: 'TRANSFERENCIA',
  },
  {
    label: 'USDT (Binance Pay)',
    currencyType: 'USDT',
    method: 'USDT (Binance Pay)',
  },
];

export const WeeklyPayrollPanel: React.FC<WeeklyPayrollPanelProps> = ({
  employees,
  onEditWorkerSalary,
  onToast,
}) => {
  const {
    staffAttendance,
    expenses,
    treasuryCommitments,
    treasuryAccounts,
    serviceOrders,
    technicians,
    addExpense,
    settleStaffAttendanceWeek,
    settleTechnicianDebtsInWeeklyPayroll,
    toggleAttendanceDeductionExcused,
    sendStaffNotification,
    settings,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const currentWeekBounds = useMemo(() => getWeekRangeMondaySunday(getLocalTodayISO()), []);
  const [anchorDate, setAnchorDate] = useState<string>(currentWeekBounds.weekStart);
  const weekBounds = useMemo(() => getWeekRangeMondaySunday(anchorDate), [anchorDate]);

  const [selectedUserId, setSelectedUserId] = useState<string>(() => employees[0]?.id || '');
  const [baseOverrideMap, setBaseOverrideMap] = useState<Record<string, string>>({});
  const [recordAsExpense, setRecordAsExpense] = useState(true);
  const [sendInternalNotif, setSendInternalNotif] = useState(true);
  const [selectedPaymentIdx, setSelectedPaymentIdx] = useState(0);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => treasuryAccounts[0]?.id || ''
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastPaidBanner, setLastPaidBanner] = useState<{
    userId: string;
    userName: string;
    phone: string;
    netPayUSD: number;
    reportText: string;
  } | null>(null);

  const workerSummaries = useMemo<WeeklyWorkerPayrollSummary[]>(() => {
    return employees.map((user) => {
      const overrideKey = `${user.id}:${weekBounds.weekStart}`;
      const rawOverride = baseOverrideMap[overrideKey];
      const parsedOverride =
        rawOverride !== undefined && rawOverride.trim() !== '' && !Number.isNaN(Number(rawOverride))
          ? Math.max(0, Number(rawOverride))
          : undefined;
      return buildWeeklyWorkerPayrollSummary({
        user,
        attendanceRecords: staffAttendance,
        expenses,
        treasuryCommitments,
        serviceOrders,
        technicians,
        weekStart: weekBounds.weekStart,
        weekEnd: weekBounds.weekEnd,
        bcvRate,
        baseOverrideUSD: parsedOverride,
      });
    });
  }, [
    employees,
    staffAttendance,
    expenses,
    treasuryCommitments,
    serviceOrders,
    technicians,
    weekBounds.weekStart,
    weekBounds.weekEnd,
    bcvRate,
    baseOverrideMap,
  ]);

  const activeSummary = useMemo(() => {
    return (
      workerSummaries.find((s) => s.user.id === selectedUserId) ||
      workerSummaries[0] ||
      null
    );
  }, [workerSummaries, selectedUserId]);

  const totals = useMemo(() => {
    return workerSummaries.reduce(
      (acc, s) => ({
        baseUSD: acc.baseUSD + s.weeklyBaseUSD,
        advancesUSD: acc.advancesUSD + s.advancesTotalUSD,
        lateUSD: acc.lateUSD + s.lateDeductionUSD,
        lateHours: acc.lateHours + s.totalLateHours,
        workshopUSD: acc.workshopUSD + s.workshopDebtTotalUSD,
        netUSD: acc.netUSD + s.netPayUSD,
      }),
      { baseUSD: 0, advancesUSD: 0, lateUSD: 0, lateHours: 0, workshopUSD: 0, netUSD: 0 }
    );
  }, [workerSummaries]);

  const previewReportText = useMemo(() => {
    if (!activeSummary) return '';
    return formatWeeklyPayrollReportText(activeSummary, settings.commercialName);
  }, [activeSummary, settings.commercialName]);

  const handleCopyReport = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
      onToast('Reporte copiado al portapapeles.');
    } catch {
      onToast('No se pudo copiar automáticamente. Selecciona el texto.');
    }
  };

  const handlePayAndSendReport = () => {
    if (!activeSummary) return;
    const { user, netPayUSD, netPayBs, unsettledLateEntries } = activeSummary;
    const reportText = formatWeeklyPayrollReportText(
      activeSummary,
      settings.commercialName,
      'PAGADO'
    );
    const paymentOpt = PAYMENT_OPTIONS[selectedPaymentIdx] || PAYMENT_OPTIONS[0];
    const selectedAccount = treasuryAccounts.find((a) => a.id === selectedAccountId);
    const payrollTag = getPayrollTag(user.id, weekBounds.weekStart);

    // 1. Register net payment in Expenses / Treasury (skipCommitmentDeduction avoids double-counting vales)
    if (recordAsExpense && netPayUSD > 0) {
      addExpense({
        date: getLocalTodayISO(),
        category: 'Nómina y Sueldos',
        description: `Pago semanal ${user.name} (${weekBounds.label})`,
        beneficiary: user.name,
        amountUSD: netPayUSD,
        amountBs: netPayBs,
        bcvRate,
        paymentCurrencyType: paymentOpt.currencyType,
        paymentMethod: paymentOpt.method,
        bsPaymentChannel: paymentOpt.channel,
        treasuryAccountId: selectedAccount?.id,
        treasuryAccountName: selectedAccount?.name,
        deductFromTreasury: Boolean(selectedAccount),
        skipTreasuryDeduction: !selectedAccount,
        skipCommitmentDeduction: true,
        notes: `${payrollTag} Base: ${formatUSD(activeSummary.weeklyBaseUSD)} · Vales: -${formatUSD(activeSummary.advancesTotalUSD)} · Tardanzas (${activeSummary.totalLateHours.toFixed(2)}h): -${formatUSD(activeSummary.lateDeductionUSD)} · Cobros taller: -${formatUSD(activeSummary.workshopDebtTotalUSD)} · Neto pagado: ${formatUSD(netPayUSD)}`,
      });
    }

    // 2. Mark unsettled late attendance entries as settled for this week
    if (unsettledLateEntries.length > 0) {
      settleStaffAttendanceWeek(
        unsettledLateEntries.map((l) => l.record.id),
        weekBounds.weekStart
      );
    }

    // 2b. Mark queued workshop direct-collection debts as deducted so they are never double-discounted
    if (activeSummary.unsettledWorkshopDebts.length > 0) {
      settleTechnicianDebtsInWeeklyPayroll(
        activeSummary.unsettledWorkshopDebts.map((d) => ({
          orderId: d.row.order.id,
          paymentId: d.row.payment.id,
          amountUSD: d.deductAmountUSD,
        })),
        weekBounds.weekStart,
        payrollTag
      );
    }

    // 3. Deliver internal notification report to the worker's account
    if (sendInternalNotif) {
      sendStaffNotification({
        recipientUserId: user.id,
        title: `Pago Semanal (${weekBounds.label}) — ${formatUSD(netPayUSD)}`,
        message: reportText,
        type: 'PAGO_SEMANAL',
        priority: 'IMPORTANTE',
      });
    }

    setLastPaidBanner({
      userId: user.id,
      userName: user.name,
      phone: user.phone || '',
      netPayUSD,
      reportText,
    });
    onToast(`Pago semanal de ${user.name} registrado y reporte generado.`);
  };

  if (employees.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Wallet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-bold text-slate-700">No hay trabajadores registrados aún</p>
        <p className="text-xs text-slate-500 mt-1">
          Crea las cuentas de tus trabajadores en &ldquo;Usuarios y Permisos&rdquo; para calcular su pago semanal, vales y tardanzas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Week Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate(shiftWeekISO(weekBounds.weekStart, -1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            title="Semana anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-2">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider leading-tight">
              Semana de pago (Lun – Dom)
            </p>
            <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
              {weekBounds.label}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAnchorDate(shiftWeekISO(weekBounds.weekStart, 1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            title="Semana siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={anchorDate}
            onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white text-slate-700"
          />
          {weekBounds.weekStart !== currentWeekBounds.weekStart && (
            <button
              type="button"
              onClick={() => setAnchorDate(currentWeekBounds.weekStart)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              Semana actual
            </button>
          )}
        </div>
      </div>

      {/* Paid Confirmation Banner with Direct WhatsApp Link */}
      {lastPaidBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-emerald-900">
                Pago semanal de {lastPaidBanner.userName} ({formatUSD(lastPaidBanner.netPayUSD)}) registrado
              </p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                El reporte con vales y horas descontadas ya fue enviado al panel del trabajador. También puedes enviárselo por WhatsApp.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {lastPaidBanner.phone.replace(/\D/g, '').length >= 7 && (
              <a
                href={buildWhatsAppSendUrl(lastPaidBanner.phone, lastPaidBanner.reportText)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Enviar por WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => handleCopyReport(lastPaidBanner.reportText, 'banner')}
              className="px-3 py-1.5 bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === 'banner' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'banner' ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Team Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Base Semanal
          </p>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatUSD(totals.baseUSD)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {formatBs(totals.baseUSD * bcvRate)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Vales / Adelantos
          </p>
          <p className="text-xl font-bold text-rose-700 font-mono tabular-nums mt-1">
            -{formatUSD(totals.advancesUSD)}
          </p>
          <p className="text-[11px] text-slate-500">En esta semana</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Tardanzas
          </p>
          <p className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            -{formatUSD(totals.lateUSD)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {totals.lateHours.toFixed(2)} h acumuladas
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Cobros Taller
          </p>
          <p className="text-xl font-bold text-blue-700 font-mono tabular-nums mt-1">
            -{formatUSD(totals.workshopUSD)}
          </p>
          <p className="text-[11px] text-slate-500">Deuda neta USD</p>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-3.5 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
            Neto a Pagar
          </p>
          <p className="text-xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
            {formatUSD(totals.netUSD)}
          </p>
          <p className="text-[11px] text-slate-300 font-mono tabular-nums">
            {formatBs(totals.netUSD * bcvRate)}
          </p>
        </div>
      </div>

      {/* Main Split View: Worker List + Detailed Weekly Settlement & Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Workers selector */}
        <div className="lg:col-span-4 space-y-2">
          {workerSummaries.map((s) => {
            const selected = activeSummary?.user.id === s.user.id;
            return (
              <button
                key={s.user.id}
                type="button"
                onClick={() => setSelectedUserId(s.user.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{s.user.name}</p>
                    <p className={`text-[11px] truncate ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {s.user.position || 'Trabajador'} ·{' '}
                      {s.hourlyRateUSD > 0 ? `${formatUSD(s.hourlyRateUSD)}/h` : 'Sin sueldo'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                      selected ? 'text-emerald-400' : 'text-slate-900'
                    }`}
                  >
                    {formatUSD(s.netPayUSD)}
                  </span>
                </div>

                <div className={`mt-2 pt-2 border-t flex items-center justify-between text-[11px] font-mono tabular-nums ${selected ? 'border-slate-700 text-slate-300' : 'border-slate-100 text-slate-500'}`}>
                  <span>
                    Vales: -{formatUSD(s.advancesTotalUSD)} · Tarde: {s.totalLateHours.toFixed(1)}h
                  </span>
                  {s.isWeekPaid ? (
                    <span className={`font-sans font-bold ${selected ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      Pagado
                    </span>
                  ) : !s.hasSalaryConfigured ? (
                    <span className={`font-sans font-bold ${selected ? 'text-amber-300' : 'text-amber-700'}`}>
                      Configurar
                    </span>
                  ) : (
                    <span className="font-sans font-semibold">Pendiente</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active Worker Weekly Breakdown & Report */}
        {activeSummary && (
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Worker Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{activeSummary.user.name}</h3>
                  {activeSummary.isWeekPaid && (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Semana pagada
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {activeSummary.hasSalaryConfigured ? (
                    <>
                      Sueldo mensual: <strong>{formatUSD(activeSummary.monthlySalaryUSD)}</strong> · Valor/hora:{' '}
                      <strong>{formatUSD(activeSummary.hourlyRateUSD)}/h</strong> ({activeSummary.workHoursPerMonth} h/mes) · Entrada:{' '}
                      {formatTime12h(activeSummary.user.scheduledStartTime || '08:00')}
                    </>
                  ) : (
                    'Este trabajador aún no tiene sueldo mensual configurado.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEditWorkerSalary(activeSummary.user)}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>{activeSummary.hasSalaryConfigured ? 'Editar sueldo' : 'Configurar sueldo'}</span>
              </button>
            </div>

            <div className="p-5 space-y-5">
              {!activeSummary.hasSalaryConfigured && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Configura el sueldo mensual (ej. $200 → $0.83/hora) para calcular automáticamente los descuentos por hora tarde y el pago semanal base.
                  </span>
                </div>
              )}

              {/* Base Weekly Pay Input */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <p className="text-xs font-bold text-slate-900">Sueldo semanal base</p>
                  <p className="text-[11px] text-slate-500">
                    Por defecto mensual ÷ 4. Puedes ajustar solo para esta semana si aplica.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500">USD</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={
                      baseOverrideMap[`${activeSummary.user.id}:${weekBounds.weekStart}`] ??
                      String(activeSummary.weeklyBaseUSD)
                    }
                    onChange={(e) =>
                      setBaseOverrideMap((prev) => ({
                        ...prev,
                        [`${activeSummary.user.id}:${weekBounds.weekStart}`]: e.target.value,
                      }))
                    }
                    className="w-28 px-2.5 py-1.5 text-sm font-bold font-mono tabular-nums text-right bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Section 1: Vales / Adelantos de la semana */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-rose-600" />
                    <span>Vales / Adelantos descontados ({activeSummary.advances.length})</span>
                  </h4>
                  <span className="text-xs font-bold font-mono tabular-nums text-rose-700">
                    -{formatUSD(activeSummary.advancesTotalUSD)}
                  </span>
                </div>
                {activeSummary.advances.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                    No se encontraron vales ni adelantos a nombre de {activeSummary.user.name} del {weekBounds.label}.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {activeSummary.advances.map((a) => (
                      <div key={a.expense.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {a.expense.description || a.expense.category}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {formatShortDateVE(a.expense.date)} · {a.expense.paymentMethod}
                          </p>
                        </div>
                        <span className="font-bold font-mono tabular-nums text-rose-700 shrink-0">
                          -{formatUSD(a.amountUSD)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 2: Horas tarde descontadas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      Horas tarde descontadas ({activeSummary.totalLateHours.toFixed(2)} h · {activeSummary.totalLateMinutes} min)
                    </span>
                  </h4>
                  <span className="text-xs font-bold font-mono tabular-nums text-amber-700">
                    -{formatUSD(activeSummary.lateDeductionUSD)}
                  </span>
                </div>
                {activeSummary.lateEntries.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                    Sin llegadas tarde registradas para {activeSummary.user.name} en esta semana.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {activeSummary.lateEntries.map((l) => (
                      <div key={l.record.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 font-mono tabular-nums">
                            {formatShortDateVE(l.record.date)} · Llegó {formatTime12h(l.record.checkInTime)}{' '}
                            <span className="font-sans font-normal text-slate-500">
                              (hora {formatTime12h(l.record.scheduledStartTime)})
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            +{l.minutesLate} min ({l.lateHours.toFixed(2)} h) × {formatUSD(l.hourlyRateUSD)}/h
                            {l.excused ? ' · Exonerado' : l.settled ? ' · Ya liquidado' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-bold font-mono tabular-nums ${
                              l.excused ? 'text-slate-400 line-through' : 'text-amber-700'
                            }`}
                          >
                            -{formatUSD(l.deductionUSD)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              toggleAttendanceDeductionExcused(l.record.id);
                              onToast(
                                l.excused
                                  ? 'Descuento reactivado para este día.'
                                  : 'Llegada tarde exonerada.'
                              );
                            }}
                            className="px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            {l.excused ? 'Cobrar' : 'Exonerar'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 3: Deuda por cobros de taller (USD) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-blue-600" />
                    <span>Deuda por cobros de taller (USD) ({activeSummary.workshopDebts.length})</span>
                  </h4>
                  <span className="text-xs font-bold font-mono tabular-nums text-blue-700">
                    -{formatUSD(activeSummary.workshopDebtTotalUSD)}
                  </span>
                </div>
                {activeSummary.workshopDebts.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                    Sin deudas por cobros de taller enviadas a descuento para esta semana.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {activeSummary.workshopDebts.map((d) => {
                      const { order, dc } = d.row;
                      return (
                        <div key={`${order.id}-${d.row.payment.id}`} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              Orden #{order.orderNumber} · {order.customerName}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Cobrado {formatUSD(dc.collectedAmountUSD)} − Com. {formatUSD(dc.commissionAmountUSD)} (compensada)
                              {d.alreadySettledThisWeek ? ' · Ya descontada' : ''}
                            </p>
                          </div>
                          <span className="font-bold font-mono tabular-nums text-blue-700 shrink-0">
                            -{formatUSD(d.deductAmountUSD)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Net Summary */}
              <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5 text-xs">
                  <p className="text-slate-300 tabular-nums">
                    Base {formatUSD(activeSummary.weeklyBaseUSD)} − Vales {formatUSD(activeSummary.advancesTotalUSD)} − Tardanzas {formatUSD(activeSummary.lateDeductionUSD)} − Taller {formatUSD(activeSummary.workshopDebtTotalUSD)}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Total descontado: <strong className="text-rose-300 font-mono">-{formatUSD(activeSummary.totalDeductionsUSD)}</strong>
                    {activeSummary.overageUSD > 0 && (
                      <> · Excedente a favor del negocio: <strong className="text-amber-300 font-mono">{formatUSD(activeSummary.overageUSD)}</strong></>
                    )}
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-[11px] font-sans font-semibold text-slate-300 uppercase">
                    Neto a pagar
                  </p>
                  <p className="text-2xl font-bold text-emerald-400 leading-tight">
                    {formatUSD(activeSummary.netPayUSD)}
                  </p>
                  <p className="text-xs text-slate-300">{formatBs(activeSummary.netPayBs)}</p>
                </div>
              </div>

              {/* Payment & Notification Controls */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={recordAsExpense}
                      onChange={(e) => setRecordAsExpense(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Registrar pago neto en Gastos / Tesorería</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sendInternalNotif}
                      onChange={(e) => setSendInternalNotif(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Enviar reporte interno al panel del trabajador</span>
                  </label>
                </div>

                {recordAsExpense && activeSummary.netPayUSD > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Forma de pago
                      </label>
                      <select
                        value={selectedPaymentIdx}
                        onChange={(e) => setSelectedPaymentIdx(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        {PAYMENT_OPTIONS.map((opt, idx) => (
                          <option key={opt.label} value={idx}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Cuenta de Tesorería (opcional)
                      </label>
                      <select
                        value={selectedAccountId}
                        onChange={(e) => setSelectedAccountId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="">No descontar de cuenta</option>
                        {treasuryAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({acc.currency})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handlePayAndSendReport}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {activeSummary.isWeekPaid
                        ? 'Reenviar Reporte Semanal'
                        : 'Registrar Pago y Enviar Reporte'}
                    </span>
                  </button>

                  {activeSummary.user.phone && activeSummary.user.phone.replace(/\D/g, '').length >= 7 && (
                    <a
                      href={buildWhatsAppSendUrl(activeSummary.user.phone, previewReportText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyReport(previewReportText, activeSummary.user.id)}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === activeSummary.user.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === activeSummary.user.id ? 'Copiado' : 'Copiar reporte'}</span>
                  </button>
                </div>
              </div>

              {/* Report Message Preview */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                  <span>Vista previa del reporte que recibirá {activeSummary.user.name}</span>
                </p>
                <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-800">
                  {previewReportText}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
