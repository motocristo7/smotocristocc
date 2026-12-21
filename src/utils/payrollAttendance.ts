import {
  AppUser,
  AttendancePunctualityStatus,
  BusinessExpense,
  ServiceOrder,
  StaffAttendanceRecord,
  Technician,
  TreasuryCommitment,
} from '../types';
import { formatTime12h } from './staffAnalytics';
import { getLocalTodayISO } from './taskNotifications';
import {
  doesDebtMatchUser,
  extractWorkshopTechnicianDebts,
  WorkshopTechnicianDebtRow,
} from './technicianDirectCollection';
import { formatBs, formatUSD } from './whatsapp';

export const DEFAULT_WORK_HOURS_PER_MONTH = 240; // 30 días x 8h estándar comercial ($200 / 240 = $0.8333 -> $0.83/h)

export function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function computeHourlyRateUSD(
  monthlySalaryUSD?: number,
  workHoursPerMonth?: number
): number {
  const monthly = Number(monthlySalaryUSD || 0);
  if (!Number.isFinite(monthly) || monthly <= 0) return 0;
  const hours =
    workHoursPerMonth && Number.isFinite(workHoursPerMonth) && workHoursPerMonth > 0
      ? Number(workHoursPerMonth)
      : DEFAULT_WORK_HOURS_PER_MONTH;
  return monthly / hours;
}

export function computeWeeklyBaseUSD(
  user: Pick<AppUser, 'monthlySalaryUSD' | 'weeklySalaryUSD'>
): number {
  const weekly = Number(user.weeklySalaryUSD || 0);
  if (Number.isFinite(weekly) && weekly > 0) return round2(weekly);
  const monthly = Number(user.monthlySalaryUSD || 0);
  if (Number.isFinite(monthly) && monthly > 0) return round2(monthly / 4);
  return 0;
}

export function computeTardinessDeduction(params: {
  minutesLate: number;
  hourlyRateUSD: number;
  bcvRate: number;
  excused?: boolean;
  status?: AttendancePunctualityStatus;
}): {
  lateHours: number;
  deductionUSD: number;
  deductionBs: number;
} {
  const { minutesLate, hourlyRateUSD, bcvRate, excused, status } = params;
  if (
    excused ||
    (status && status !== 'TARDE') ||
    !Number.isFinite(minutesLate) ||
    minutesLate <= 0 ||
    !Number.isFinite(hourlyRateUSD) ||
    hourlyRateUSD <= 0
  ) {
    return { lateHours: 0, deductionUSD: 0, deductionBs: 0 };
  }
  const lateHours = round2(minutesLate / 60);
  const deductionUSD = round2((minutesLate / 60) * hourlyRateUSD);
  const safeRate = Number.isFinite(bcvRate) && bcvRate > 0 ? bcvRate : 0;
  const deductionBs = round2(deductionUSD * safeRate);
  return { lateHours, deductionUSD, deductionBs };
}

function parseLocalDateISO(dateISO: string): Date {
  const parts = dateISO.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  return new Date();
}

export function getWeekRangeMondaySunday(anchorDateISO?: string): {
  weekStart: string;
  weekEnd: string;
  label: string;
} {
  const base = anchorDateISO ? parseLocalDateISO(anchorDateISO) : new Date();
  const day = base.getDay(); // 0=Dom, 1=Lun .. 6=Sáb
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekStart = getLocalTodayISO(monday);
  const weekEnd = getLocalTodayISO(sunday);
  return {
    weekStart,
    weekEnd,
    label: `${formatShortDateVE(weekStart)} al ${formatShortDateVE(weekEnd)}`,
  };
}

export function shiftWeekISO(anchorDateISO: string, deltaWeeks: number): string {
  const base = parseLocalDateISO(anchorDateISO);
  base.setDate(base.getDate() + deltaWeeks * 7);
  return getLocalTodayISO(base);
}

export function formatShortDateVE(dateISO?: string): string {
  if (!dateISO || dateISO.length < 10) return '—';
  const [y, m, d] = dateISO.slice(0, 10).split('-');
  if (!y || !m || !d) return dateISO;
  return `${d}/${m}/${y}`;
}

export function normalizeMatchText(text?: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesWorkerName(candidateText?: string, workerName?: string): boolean {
  const cand = normalizeMatchText(candidateText);
  const worker = normalizeMatchText(workerName);
  if (!cand || !worker) return false;
  if (cand.includes(worker) || worker.includes(cand)) return true;

  // Match first token (e.g. "Peter" against "Peter Gómez") when distinctive (>= 3 chars)
  const workerTokens = worker.split(' ').filter((t) => t.length >= 3);
  const candTokens = cand.split(' ').filter((t) => t.length >= 3);
  if (workerTokens.length > 0 && candTokens.length > 0) {
    // Check exact first-name match as whole word
    const firstName = workerTokens[0];
    if (candTokens.includes(firstName)) return true;
  }
  return false;
}

export function getPayrollTag(userId: string, weekStart: string): string {
  return `[NOMINA:${userId}:${weekStart}]`;
}

export interface WeeklyLateEntry {
  record: StaffAttendanceRecord;
  minutesLate: number;
  lateHours: number;
  hourlyRateUSD: number;
  deductionUSD: number;
  deductionBs: number;
  excused: boolean;
  settled: boolean;
}

export interface WeeklyAdvanceEntry {
  expense: BusinessExpense;
  amountUSD: number;
  amountBs: number;
}

export interface WeeklyWorkshopDebtEntry {
  row: WorkshopTechnicianDebtRow;
  deductAmountUSD: number;
  deductAmountBs: number;
  alreadySettledThisWeek: boolean;
}

export interface WeeklyWorkerPayrollSummary {
  user: AppUser;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  bcvRate: number;
  monthlySalaryUSD: number;
  workHoursPerMonth: number;
  hourlyRateUSD: number;
  weeklyBaseUSD: number;
  weeklyBaseBs: number;
  lateEntries: WeeklyLateEntry[];
  unsettledLateEntries: WeeklyLateEntry[];
  totalLateMinutes: number;
  totalLateHours: number;
  lateDeductionUSD: number;
  lateDeductionBs: number;
  advances: WeeklyAdvanceEntry[];
  advancesTotalUSD: number;
  advancesTotalBs: number;
  workshopDebts: WeeklyWorkshopDebtEntry[];
  unsettledWorkshopDebts: WeeklyWorkshopDebtEntry[];
  workshopDebtTotalUSD: number;
  workshopDebtTotalBs: number;
  totalDeductionsUSD: number;
  totalDeductionsBs: number;
  netPayUSD: number;
  netPayBs: number;
  overageUSD: number; // Si los descuentos superan el sueldo semanal base
  hasSalaryConfigured: boolean;
  settledLateCount: number;
  paidPayrollExpenses: BusinessExpense[];
  isWeekPaid: boolean;
}

export function buildWeeklyWorkerPayrollSummary(params: {
  user: AppUser;
  attendanceRecords: StaffAttendanceRecord[];
  expenses: BusinessExpense[];
  treasuryCommitments: TreasuryCommitment[];
  serviceOrders?: ServiceOrder[];
  technicians?: Technician[];
  weekStart: string;
  weekEnd: string;
  bcvRate: number;
  baseOverrideUSD?: number;
}): WeeklyWorkerPayrollSummary {
  const {
    user,
    attendanceRecords,
    expenses,
    treasuryCommitments,
    serviceOrders = [],
    technicians = [],
    weekStart,
    weekEnd,
    bcvRate,
    baseOverrideUSD,
  } = params;

  const safeBcv = Number.isFinite(bcvRate) && bcvRate > 0 ? bcvRate : 1;
  const monthlySalaryUSD = Number(user.monthlySalaryUSD || 0);
  const workHoursPerMonth =
    user.workHoursPerMonth && user.workHoursPerMonth > 0
      ? Number(user.workHoursPerMonth)
      : DEFAULT_WORK_HOURS_PER_MONTH;
  const hourlyRateUSD = computeHourlyRateUSD(monthlySalaryUSD, workHoursPerMonth);
  const computedBaseUSD = computeWeeklyBaseUSD(user);
  const weeklyBaseUSD =
    baseOverrideUSD !== undefined && Number.isFinite(baseOverrideUSD) && baseOverrideUSD >= 0
      ? round2(baseOverrideUSD)
      : computedBaseUSD;
  const weeklyBaseBs = round2(weeklyBaseUSD * safeBcv);
  const hasSalaryConfigured = monthlySalaryUSD > 0 || (user.weeklySalaryUSD || 0) > 0;

  const commitmentMap = new Map<string, TreasuryCommitment>();
  for (const c of treasuryCommitments) {
    commitmentMap.set(c.id, c);
  }

  // 1. Late attendance records in [weekStart, weekEnd]
  const lateEntries: WeeklyLateEntry[] = attendanceRecords
    .filter(
      (r) =>
        r.userId === user.id &&
        r.date >= weekStart &&
        r.date <= weekEnd &&
        r.punctualityStatus === 'TARDE' &&
        (r.minutesLate || 0) > 0
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((record) => {
      const effectiveRate =
        hourlyRateUSD > 0 ? hourlyRateUSD : Number(record.hourlyRateUSD || 0);
      const excused = Boolean(record.deductionExcused);
      const settled = Boolean(record.payrollSettled);
      const calc = computeTardinessDeduction({
        minutesLate: record.minutesLate || 0,
        hourlyRateUSD: effectiveRate,
        bcvRate: safeBcv,
        excused,
        status: record.punctualityStatus,
      });
      return {
        record,
        minutesLate: record.minutesLate || 0,
        lateHours: excused ? round2((record.minutesLate || 0) / 60) : calc.lateHours,
        hourlyRateUSD: effectiveRate,
        deductionUSD: excused ? 0 : calc.deductionUSD,
        deductionBs: excused ? 0 : calc.deductionBs,
        excused,
        settled,
      };
    });

  const payrollTag = getPayrollTag(user.id, weekStart);
  const paidPayrollExpenses = expenses.filter((e) => {
    const noteText = `${e.notes || ''} ${e.description || ''}`;
    return noteText.includes(payrollTag);
  });
  const isWeekPaid =
    paidPayrollExpenses.length > 0 ||
    (lateEntries.length > 0 && lateEntries.every((l) => l.settled || l.excused) && lateEntries.some((l) => l.settled));

  // If the week is already paid, summarize all non-excused late entries for accurate reporting.
  // Otherwise, count only active (non-excused, unsettled) late entries to avoid double-deducting.
  const countedLateEntries = lateEntries.filter(
    (l) => !l.excused && (isWeekPaid ? true : !l.settled)
  );
  const unsettledLateEntries = lateEntries.filter((l) => !l.excused && !l.settled);

  const totalLateMinutes = countedLateEntries.reduce((sum, l) => sum + l.minutesLate, 0);
  const totalLateHours = round2(totalLateMinutes / 60);
  const lateDeductionUSD = round2(countedLateEntries.reduce((sum, l) => sum + l.deductionUSD, 0));
  const lateDeductionBs = round2(lateDeductionUSD * safeBcv);
  const settledLateCount = lateEntries.filter((l) => l.settled).length;

  // 2. Vales / Adelantos de sueldo in [weekStart, weekEnd]
  const advances: WeeklyAdvanceEntry[] = expenses
    .filter((e) => {
      if (e.date < weekStart || e.date > weekEnd) return false;
      const noteText = `${e.notes || ''} ${e.description || ''}`;
      if (noteText.includes('[NOMINA:')) return false;

      const catNorm = normalizeMatchText(e.category);
      const descNorm = normalizeMatchText(e.description);
      const isAdvanceLike =
        Boolean(e.isSalaryAdvance) ||
        catNorm.includes('vale') ||
        catNorm.includes('adelanto') ||
        descNorm.includes('vale') ||
        descNorm.includes('adelanto');
      if (!isAdvanceLike) return false;

      const linkedCommitment = e.linkedCommitmentId
        ? commitmentMap.get(e.linkedCommitmentId)
        : undefined;
      return (
        matchesWorkerName(e.beneficiary, user.name) ||
        matchesWorkerName(linkedCommitment?.workerName, user.name) ||
        matchesWorkerName(e.linkedCommitmentTitle, user.name) ||
        matchesWorkerName(linkedCommitment?.title, user.name) ||
        matchesWorkerName(e.description, user.name)
      );
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((expense) => {
      const amountUSD = round2(
        expense.salaryAdvanceAppliedUSD && expense.salaryAdvanceAppliedUSD > 0
          ? expense.salaryAdvanceAppliedUSD
          : expense.amountUSD || 0
      );
      const amountBs = round2(
        expense.amountBs && expense.amountBs > 0 && expense.amountUSD === amountUSD
          ? expense.amountBs
          : amountUSD * safeBcv
      );
      return { expense, amountUSD, amountBs };
    });

  const advancesTotalUSD = round2(advances.reduce((sum, a) => sum + a.amountUSD, 0));
  const advancesTotalBs = round2(advancesTotalUSD * safeBcv);

  // 3. Deuda por cobros de taller (USD) enviados a descuento semanal o ya descontados en esta semana
  const allDebtRows = extractWorkshopTechnicianDebts(serviceOrders, { includeReversed: false });
  const workshopDebts: WeeklyWorkshopDebtEntry[] = [];
  for (const row of allDebtRows) {
    const { dc } = row;
    if (!doesDebtMatchUser(dc, user, technicians)) continue;
    const isSettledThisWeek = Boolean(
      dc.weeklyPayrollSettledAt &&
        (dc.weeklyPayrollTag === payrollTag || dc.sentToWeeklyPayrollWeekStart === weekStart)
    );
    const isQueuedThisWeek =
      !dc.weeklyPayrollSettledAt &&
      dc.status === 'EN_DESCUENTO_SEMANAL' &&
      dc.sentToWeeklyPayrollWeekStart === weekStart &&
      dc.remainingDebtUSD > 0.009;

    if (isSettledThisWeek) {
      const amount = round2(dc.weeklyDeductedUSD > 0 ? dc.weeklyDeductedUSD : dc.netDebtUSD);
      workshopDebts.push({
        row,
        deductAmountUSD: amount,
        deductAmountBs: round2(amount * safeBcv),
        alreadySettledThisWeek: true,
      });
    } else if (isQueuedThisWeek) {
      const amount = round2(dc.remainingDebtUSD);
      workshopDebts.push({
        row,
        deductAmountUSD: amount,
        deductAmountBs: round2(amount * safeBcv),
        alreadySettledThisWeek: false,
      });
    }
  }

  const unsettledWorkshopDebts = workshopDebts.filter((d) => !d.alreadySettledThisWeek);
  const workshopDebtTotalUSD = round2(
    workshopDebts.reduce((sum, d) => sum + d.deductAmountUSD, 0)
  );
  const workshopDebtTotalBs = round2(workshopDebtTotalUSD * safeBcv);

  const totalDeductionsUSD = round2(advancesTotalUSD + lateDeductionUSD + workshopDebtTotalUSD);
  const totalDeductionsBs = round2(totalDeductionsUSD * safeBcv);
  const rawNetUSD = round2(weeklyBaseUSD - totalDeductionsUSD);
  const netPayUSD = rawNetUSD > 0 ? rawNetUSD : 0;
  const overageUSD = rawNetUSD < 0 ? round2(Math.abs(rawNetUSD)) : 0;
  const netPayBs = round2(netPayUSD * safeBcv);

  return {
    user,
    weekStart,
    weekEnd,
    weekLabel: `${formatShortDateVE(weekStart)} al ${formatShortDateVE(weekEnd)}`,
    bcvRate: safeBcv,
    monthlySalaryUSD,
    workHoursPerMonth,
    hourlyRateUSD,
    weeklyBaseUSD,
    weeklyBaseBs,
    lateEntries,
    unsettledLateEntries,
    totalLateMinutes,
    totalLateHours,
    lateDeductionUSD,
    lateDeductionBs,
    advances,
    advancesTotalUSD,
    advancesTotalBs,
    workshopDebts,
    unsettledWorkshopDebts,
    workshopDebtTotalUSD,
    workshopDebtTotalBs,
    totalDeductionsUSD,
    totalDeductionsBs,
    netPayUSD,
    netPayBs,
    overageUSD,
    hasSalaryConfigured,
    settledLateCount,
    paidPayrollExpenses,
    isWeekPaid,
  };
}

export function formatWeeklyPayrollReportText(
  summary: WeeklyWorkerPayrollSummary,
  businessName: string,
  statusLabel: 'PAGADO' | 'PRELIMINAR' = summary.isWeekPaid ? 'PAGADO' : 'PRELIMINAR'
): string {
  const lines: string[] = [];
  lines.push(`*REPORTE SEMANAL DE PAGO — ${businessName.toUpperCase()}*`);
  lines.push(`Trabajador: *${summary.user.name}*${summary.user.position ? ` (${summary.user.position})` : ''}`);
  lines.push(`Semana: ${summary.weekLabel}`);
  lines.push(`Estado: ${statusLabel === 'PAGADO' ? 'PAGADO ✅' : 'RESUMEN PREVIO'}`);
  if (summary.monthlySalaryUSD > 0) {
    lines.push(
      `Sueldo ref.: ${formatUSD(summary.monthlySalaryUSD)}/mes · Valor hora: ${formatUSD(summary.hourlyRateUSD)}/h (${summary.workHoursPerMonth} h/mes)`
    );
  }
  lines.push('');
  lines.push(`• Sueldo semanal base: *${formatUSD(summary.weeklyBaseUSD)}* (${formatBs(summary.weeklyBaseBs)})`);

  lines.push('');
  lines.push(`*VALES / ADELANTOS DESCONTADOS (${summary.advances.length}):*`);
  if (summary.advances.length === 0) {
    lines.push(`• Sin vales registrados esta semana: $0.00`);
  } else {
    for (const a of summary.advances) {
      const label = a.expense.description || a.expense.category || 'Vale de sueldo';
      lines.push(`• ${formatShortDateVE(a.expense.date)} — ${label}: -${formatUSD(a.amountUSD)}`);
    }
    lines.push(`Subtotal vales: *-${formatUSD(summary.advancesTotalUSD)}*`);
  }

  lines.push('');
  const activeLate = summary.lateEntries.filter((l) => !l.excused);
  lines.push(`*HORAS TARDE DESCONTADAS (${summary.totalLateHours.toFixed(2)} h · ${summary.totalLateMinutes} min):*`);
  if (activeLate.length === 0) {
    lines.push(`• Sin descuentos por tardanza esta semana: $0.00`);
  } else {
    for (const l of activeLate) {
      lines.push(
        `• ${formatShortDateVE(l.record.date)} — Llegó ${formatTime12h(l.record.checkInTime)} (hora ${formatTime12h(l.record.scheduledStartTime)}) · ${l.lateHours.toFixed(2)} h (${l.minutesLate} min): -${formatUSD(l.deductionUSD)}`
      );
    }
    lines.push(`Subtotal tardanzas: *-${formatUSD(summary.lateDeductionUSD)}*`);
  }

  const excusedLate = summary.lateEntries.filter((l) => l.excused);
  if (excusedLate.length > 0) {
    lines.push(`• (${excusedLate.length} llegada(s) tarde exonerada(s) sin descuento)`);
  }

  lines.push('');
  lines.push(`*DEUDA POR COBROS DE TALLER (USD) (${summary.workshopDebts.length}):*`);
  if (summary.workshopDebts.length === 0) {
    lines.push(`• Sin deudas por cobros de taller esta semana: $0.00`);
  } else {
    for (const d of summary.workshopDebts) {
      const { order, dc } = d.row;
      lines.push(
        `• Orden #${order.orderNumber} (${order.customerName}) — Cobrado ${formatUSD(dc.collectedAmountUSD)} − Com. ${formatUSD(dc.commissionAmountUSD)} (compensada): -${formatUSD(d.deductAmountUSD)}`
      );
    }
    lines.push(`Subtotal cobros taller: *-${formatUSD(summary.workshopDebtTotalUSD)}*`);
  }

  lines.push('');
  lines.push(`Total descontado: *-${formatUSD(summary.totalDeductionsUSD)}*`);
  lines.push(
    `*NETO A ${statusLabel === 'PAGADO' ? 'RECIBIR (PAGADO)' : 'PAGAR'}: ${formatUSD(summary.netPayUSD)}*`
  );
  lines.push(`Equivalente BCV (${summary.bcvRate.toFixed(2)}): *${formatBs(summary.netPayBs)}*`);
  if (summary.overageUSD > 0) {
    lines.push(`Saldo a favor de la empresa (excedente de vales/horas): ${formatUSD(summary.overageUSD)}`);
  }

  return lines.join('\n');
}
