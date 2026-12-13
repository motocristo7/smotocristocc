import { TreasuryCommitment, TreasuryCommitmentRecurrence } from '../types';

function normalizePayrollKeyText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isRecurringPayrollCommitment(
  cm: Pick<
    TreasuryCommitment,
    'category' | 'recurrenceFrequency' | 'isRecurringMonthly' | 'recurrenceGroupId'
  >
): boolean {
  if (cm.category !== 'NOMINA_SUELDOS') return false;
  const freq: TreasuryCommitmentRecurrence =
    cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
  return freq !== 'UNICO' || Boolean(cm.recurrenceGroupId);
}

export function getPayrollSeriesKey(cm: TreasuryCommitment): string {
  if (cm.recurrenceGroupId) {
    return `grp:${cm.recurrenceGroupId}`;
  }
  const freq: TreasuryCommitmentRecurrence =
    cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
  const subject = normalizePayrollKeyText(cm.workerName || cm.title);
  return `legacy:${subject}:${freq}`;
}

/**
 * Para gastos fijos de nómina que se repiten periódicamente (semanal/quincenal/mensual),
 * selecciona únicamente UNA ocurrencia impaga activa por cada serie de nómina:
 * - Si hay vencidos sin liquidar (dueDate < todayYMD), elige el más cercano ya vencido (mayor dueDate < todayYMD).
 * - Si no hay vencidos pendientes (o ya fueron liquidados), elige el más próximo por vencer (menor dueDate >= todayYMD).
 * - Cuando esa ocurrencia se liquida (isPaid = true), automáticamente pasa a mostrarse el siguiente pago.
 */
export function selectActiveRecurringPayrollIds(
  commitments: TreasuryCommitment[],
  todayYMD: string
): Set<string> {
  const activeIds = new Set<string>();
  const seriesMap = new Map<string, TreasuryCommitment[]>();

  commitments.forEach((cm) => {
    if (!isRecurringPayrollCommitment(cm)) return;
    const key = getPayrollSeriesKey(cm);
    const list = seriesMap.get(key) || [];
    list.push(cm);
    seriesMap.set(key, list);
  });

  seriesMap.forEach((items) => {
    const unpaid = items.filter((cm) => !cm.isPaid);
    if (unpaid.length === 0) return;

    const latestPaidDueDate = items
      .filter((cm) => cm.isPaid && Boolean(cm.dueDate))
      .map((cm) => cm.dueDate)
      .sort()
      .pop();

    const afterLastPaid = latestPaidDueDate
      ? unpaid.filter((cm) => (cm.dueDate || '') >= latestPaidDueDate)
      : unpaid;
    const candidates = afterLastPaid.length > 0 ? afterLastPaid : unpaid;

    const overdue = candidates
      .filter((cm) => (cm.dueDate || '') < todayYMD)
      .sort(
        (a, b) =>
          (b.dueDate || '').localeCompare(a.dueDate || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );

    if (overdue.length > 0) {
      activeIds.add(overdue[0].id);
      return;
    }

    const upcoming = candidates
      .filter((cm) => (cm.dueDate || '') >= todayYMD)
      .sort(
        (a, b) =>
          (a.dueDate || '').localeCompare(b.dueDate || '') ||
          (a.createdAt || '').localeCompare(b.createdAt || '')
      );

    if (upcoming.length > 0) {
      activeIds.add(upcoming[0].id);
    }
  });

  return activeIds;
}

export function shouldIncludeCommitmentInPayrollList(
  cm: TreasuryCommitment,
  activePayrollIds: Set<string>,
  options?: { allowId?: string }
): boolean {
  if (options?.allowId && cm.id === options.allowId) return true;
  if (cm.isPaid) return true;
  if (!isRecurringPayrollCommitment(cm)) return true;
  return activePayrollIds.has(cm.id);
}
