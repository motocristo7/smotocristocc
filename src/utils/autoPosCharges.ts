import {
  TreasuryAccount,
  TreasuryCommitment,
  TreasuryCommitmentRecurrence,
  TreasuryMovement,
} from '../types';

export const AUTO_POS_ORIGIN = 'AUTO_POS' as const;

export const DEFAULT_DAILY_POS_TITLE = 'SERV MTTO POSNATIVA';
export const DEFAULT_DAILY_POS_USD = 0.85;
export const DEFAULT_MONTHLY_POS_TITLE = 'Mantenimiento Mensual POS Banesco';

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAutoPosMovement(
  mv: Pick<TreasuryMovement, 'movementOrigin' | 'description' | 'notes'>
): boolean {
  if (mv.movementOrigin === AUTO_POS_ORIGIN) return true;
  const normNotes = normalizeText(mv.notes);
  return normNotes.includes('auto pos');
}

export function isAutoPosCommitment(
  cm: Pick<TreasuryCommitment, 'isAutoPosCharge' | 'autoDeductOnOpen' | 'title'>
): boolean {
  if (cm.isAutoPosCharge) return true;
  if (cm.autoDeductOnOpen) return true;
  const normTitle = normalizeText(cm.title);
  return (
    normTitle.includes('posnativa') ||
    normTitle.includes('serv mtto') ||
    (normTitle.includes('mantenimiento') && normTitle.includes('pos')) ||
    (normTitle.includes('banesco') && normTitle.includes('pos'))
  );
}

export function getEffectiveCommitmentRecurrence(
  cm: Pick<TreasuryCommitment, 'recurrenceFrequency' | 'isRecurringMonthly'>
): TreasuryCommitmentRecurrence {
  if (cm.recurrenceFrequency) return cm.recurrenceFrequency;
  if (cm.isRecurringMonthly) return 'MENSUAL';
  return 'UNICO';
}

export function getDefaultBanescoPosAccount(
  accounts: TreasuryAccount[]
): TreasuryAccount | null {
  const businessBsAccounts = accounts.filter(
    (a) => !a.isPersonalAccount && a.currency === 'BS'
  );
  if (businessBsAccounts.length === 0) {
    return accounts.find((a) => !a.isPersonalAccount) || null;
  }

  const banescoSmccPos = businessBsAccounts.find((a) => {
    const n = normalizeText(`${a.name} ${a.institution || ''}`);
    return n.includes('banesco') && (n.includes('smcc') || n.includes('pos'));
  });
  if (banescoSmccPos) return banescoSmccPos;

  const anyBanesco = businessBsAccounts.find((a) =>
    normalizeText(`${a.name} ${a.institution || ''}`).includes('banesco')
  );
  if (anyBanesco) return anyBanesco;

  const anyBank = businessBsAccounts.find((a) => a.group === 'BANCO_NACIONAL');
  return anyBank || businessBsAccounts[0];
}

export function computeAutoPosChargeAmounts(
  cm: Pick<
    TreasuryCommitment,
    | 'amountUSD'
    | 'bcvRate'
    | 'paymentCurrency'
    | 'exchangeRateType'
    | 'appliedExchangeRate'
    | 'isFixedBsAmount'
    | 'fixedAmountBs'
  >,
  liveBcvRate: number
): { amountUSD: number; amountBs: number; appliedRate: number } {
  const safeBcv = Number(liveBcvRate) > 0 ? Number(liveBcvRate) : Number(cm.bcvRate) > 0 ? Number(cm.bcvRate) : 1;
  const rateType = cm.exchangeRateType || 'BCV';
  const appliedRate =
    cm.paymentCurrency === 'BS' && rateType !== 'BCV' && Number(cm.appliedExchangeRate) > 0
      ? Number(cm.appliedExchangeRate)
      : safeBcv;

  if (cm.isFixedBsAmount && Number(cm.fixedAmountBs) > 0) {
    const fixedBs = Math.round(Number(cm.fixedAmountBs) * 100) / 100;
    const equivUSD = Math.round((fixedBs / appliedRate) * 100) / 100;
    return { amountUSD: equivUSD, amountBs: fixedBs, appliedRate };
  }

  const usd = Math.round(Math.max(0, Number(cm.amountUSD) || 0) * 100) / 100;
  const bs = Math.round(usd * appliedRate * 100) / 100;
  return { amountUSD: usd, amountBs: bs, appliedRate };
}

export function hasAutoPosMovementForPeriod(
  movements: TreasuryMovement[],
  commitments: TreasuryCommitment[],
  targetCommitment: TreasuryCommitment,
  targetDate: string
): boolean {
  const freq = getEffectiveCommitmentRecurrence(targetCommitment);
  const normTargetTitle = normalizeText(targetCommitment.title);
  const targetGroupId = targetCommitment.recurrenceGroupId;
  const targetMonthPrefix = targetDate.slice(0, 7);

  const sameGroupCommitmentIds = new Set<string>([targetCommitment.id]);
  if (targetGroupId) {
    commitments.forEach((c) => {
      if (c.recurrenceGroupId === targetGroupId) {
        sameGroupCommitmentIds.add(c.id);
      }
    });
  }

  return movements.some((mv) => {
    if (mv.isPersonalMovement || mv.type === 'INGRESO') return false;
    const mvDate = (mv.date || '').slice(0, 10);
    if (!mvDate) return false;

    const samePeriod =
      freq === 'MENSUAL'
        ? mvDate.slice(0, 7) === targetMonthPrefix
        : mvDate === targetDate;
    if (!samePeriod) return false;

    if (mv.commitmentId && sameGroupCommitmentIds.has(mv.commitmentId)) {
      return true;
    }

    const normMvDesc = normalizeText(mv.description);
    if (normTargetTitle && normMvDesc === normTargetTitle && (isAutoPosMovement(mv) || mv.type === 'PAGO_PLANIFICADO' || mv.type === 'GASTO')) {
      return true;
    }

    return false;
  });
}

export function getAutoPosNoticeItems(
  movements: TreasuryMovement[],
  commitments: TreasuryCommitment[],
  todayYMD: string
): {
  autoMovements: TreasuryMovement[];
  pendingCommitments: TreasuryCommitment[];
  totalPendingCount: number;
  totalTodayBs: number;
  totalTodayUSD: number;
} {
  const autoMovements = movements
    .filter((mv) => {
      if (mv.isPersonalMovement || mv.type === 'INGRESO') return false;
      if (!isAutoPosMovement(mv)) return false;
      const isToday = (mv.date || '').slice(0, 10) === todayYMD;
      const isPendingReconciliation = mv.reconciliationStatus === 'PENDIENTE_CONCILIAR';
      return isToday || isPendingReconciliation;
    })
    .sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );

  const pendingCommitments = commitments
    .filter((cm) => {
      if (cm.isPaid) return false;
      if (!cm.autoDeductOnOpen && !cm.isAutoPosCharge) return false;
      if (cm.autoDeductMode !== 'PENDIENTE_CONCILIAR') return false;
      if (cm.recurrenceActive === false) return false;
      return (cm.dueDate || '').slice(0, 10) <= todayYMD;
    })
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  const totalPendingCount =
    autoMovements.filter((m) => m.reconciliationStatus === 'PENDIENTE_CONCILIAR').length +
    pendingCommitments.length;

  const todayAutoMovs = autoMovements.filter((m) => (m.date || '').slice(0, 10) === todayYMD);
  const totalTodayBs =
    Math.round(todayAutoMovs.reduce((sum, m) => sum + (Number(m.amountBs) || 0), 0) * 100) / 100;
  const totalTodayUSD =
    Math.round(todayAutoMovs.reduce((sum, m) => sum + (Number(m.amountUSD) || 0), 0) * 100) / 100;

  return {
    autoMovements,
    pendingCommitments,
    totalPendingCount,
    totalTodayBs,
    totalTodayUSD,
  };
}
