import { TreasuryAccount, TreasuryMovement } from '../types';

/**
 * Venezuela Standard Time (VET) is permanently UTC-4 (no DST).
 */
const VENEZUELA_UTC_OFFSET_MS = -4 * 60 * 60 * 1000;
const POS_SETTLEMENT_HOUR_VET = 7; // 7:00 AM Venezuela time

/**
 * Checks whether a Treasury account corresponds to SMCC Banesco (4333).
 */
export function isSmccBanescoAccount(
  account?: Pick<TreasuryAccount, 'id' | 'name' | 'accountNumber'> | null
): boolean {
  if (!account) return false;
  if (account.id === 'acc-banesco-smcc') return true;
  const descriptor = `${account.name || ''} ${account.accountNumber || ''}`;
  return /4333|banesco\s*smcc|smcc\s*banesco|\bsmcc\b/i.test(descriptor);
}

/**
 * Checks whether a Treasury movement is currently pending deferred settlement
 * (i.e. NOT yet registered in Treasury liquidity / account balance).
 */
export function isPendingTreasurySettlement(
  movement?: Pick<TreasuryMovement, 'settlementStatus'> | null
): boolean {
  return movement?.settlementStatus === 'PENDIENTE';
}

/**
 * Returns the YYYY-MM-DD calendar date in Venezuela time (UTC-4) for a given Date.
 */
export function getVenezuelaDateYMD(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + VENEZUELA_UTC_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes the next calendar day at 07:00:00 AM Venezuela time (UTC-4 = 11:00:00Z)
 * for a given sale timestamp (ISO string or YYYY-MM-DD).
 */
export function computeNextDay7amVenezuela(sourceDateIsoOrYmd?: string): {
  scheduledAtISO: string;
  settlementDateYMD: string;
  saleDateYMD: string;
} {
  let year: number;
  let monthIdx: number;
  let day: number;

  const trimmed = (sourceDateIsoOrYmd || '').trim();
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (ymdMatch) {
    year = Number(ymdMatch[1]);
    monthIdx = Number(ymdMatch[2]) - 1;
    day = Number(ymdMatch[3]);
  } else {
    const parsed = trimmed ? new Date(trimmed) : new Date();
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    const shifted = new Date(safeDate.getTime() + VENEZUELA_UTC_OFFSET_MS);
    year = shifted.getUTCFullYear();
    monthIdx = shifted.getUTCMonth();
    day = shifted.getUTCDate();
  }

  const saleDateYMD = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  // 07:00:00 VET (UTC-4) === 11:00:00 UTC on (day + 1)
  const utcHourFor7amVet = POS_SETTLEMENT_HOUR_VET + 4; // 11
  const scheduledUtcDate = new Date(Date.UTC(year, monthIdx, day + 1, utcHourFor7amVet, 0, 0, 0));

  const settlementDateYMD = `${scheduledUtcDate.getUTCFullYear()}-${String(
    scheduledUtcDate.getUTCMonth() + 1
  ).padStart(2, '0')}-${String(scheduledUtcDate.getUTCDate()).padStart(2, '0')}`;

  return {
    scheduledAtISO: scheduledUtcDate.toISOString(),
    settlementDateYMD,
    saleDateYMD,
  };
}

/**
 * Determines whether an automatic income movement from a sale/payment should be
 * deferred until 7:00 AM VET the following day instead of crediting Treasury immediately.
 *
 * Applies ONLY to 'Punto de Venta (Bs)' payments targeting SMCC Banesco (4333)
 * whose scheduled next-day 7:00 AM VET time has not yet arrived.
 */
export function shouldDeferPosSettlementToNextDay7am(
  paymentMethod: string,
  targetAccount?: Pick<TreasuryAccount, 'id' | 'name' | 'accountNumber'> | null,
  saleTimestampIsoOrYmd?: string,
  nowMs: number = Date.now()
): {
  defer: boolean;
  scheduledAtISO?: string;
  settlementDateYMD?: string;
} {
  if (paymentMethod !== 'Punto de Venta (Bs)') {
    return { defer: false };
  }
  if (!isSmccBanescoAccount(targetAccount)) {
    return { defer: false };
  }
  const { scheduledAtISO, settlementDateYMD } = computeNextDay7amVenezuela(saleTimestampIsoOrYmd);
  const scheduledMs = new Date(scheduledAtISO).getTime();
  if (Number.isNaN(scheduledMs) || nowMs >= scheduledMs) {
    return { defer: false };
  }
  return {
    defer: true,
    scheduledAtISO,
    settlementDateYMD,
  };
}

/**
 * Checks whether a pending movement has reached or passed its scheduled settlement time.
 */
export function isPendingSettlementDue(
  movement?: Pick<TreasuryMovement, 'settlementStatus' | 'scheduledSettlementAt'> | null,
  nowMs: number = Date.now()
): boolean {
  if (!movement || movement.settlementStatus !== 'PENDIENTE') return false;
  if (!movement.scheduledSettlementAt) return true;
  const scheduledMs = new Date(movement.scheduledSettlementAt).getTime();
  if (Number.isNaN(scheduledMs)) return true;
  return nowMs >= scheduledMs;
}

/**
 * Formats a scheduled settlement ISO timestamp into a concise Spanish label in Venezuela time.
 */
export function formatScheduledSettlementVenezuela(scheduledAtISO?: string): string {
  if (!scheduledAtISO) return 'Mañana · 7:00 a. m.';
  const target = new Date(scheduledAtISO);
  if (Number.isNaN(target.getTime())) return 'Mañana · 7:00 a. m.';

  const targetYmd = getVenezuelaDateYMD(target);
  const todayYmd = getVenezuelaDateYMD(new Date());

  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const tomorrowUtc = new Date(Date.UTC(ty, tm - 1, td + 1, 12, 0, 0));
  const tomorrowYmd = `${tomorrowUtc.getUTCFullYear()}-${String(
    tomorrowUtc.getUTCMonth() + 1
  ).padStart(2, '0')}-${String(tomorrowUtc.getUTCDate()).padStart(2, '0')}`;

  const timeLabel = new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(target);

  if (targetYmd === todayYmd) {
    return `Hoy · ${timeLabel}`;
  }
  if (targetYmd === tomorrowYmd) {
    return `Mañana · ${timeLabel}`;
  }

  const dateLabel = new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(target);
  return `${dateLabel} · ${timeLabel}`;
}
