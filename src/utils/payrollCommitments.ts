import { TreasuryCommitment, TreasuryCommitmentRecurrence } from '../types';

function normalizePayrollKeyText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_FILLER_TOKENS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'para',
  'por',
  'en',
  'al',
  'sr',
  'sra',
  'don',
  'y',
]);

const PAYROLL_TITLE_STOPWORDS = new Set([
  ...GENERIC_FILLER_TOKENS,
  'sueldo',
  'sueldos',
  'salario',
  'salarios',
  'semana',
  'semanal',
  'semanas',
  'quincena',
  'quincenal',
  'quincenas',
  'mensual',
  'mes',
  'nomina',
  'nominas',
  'pago',
  'pagos',
  'trabajador',
  'trabajadora',
  'empleado',
  'empleada',
  'personal',
  'fijo',
  'fija',
  'turno',
  'sem',
]);

const NON_SALARY_EXCLUDED_KEYWORDS = [
  'adelanto',
  'vale',
  'prestamo',
  'bono',
  'utilidad',
  'liquidacion',
  'vacacion',
  'comision',
  'aguinaldo',
  'reintegro',
  'retroactivo',
  'descuento',
  'extra',
];

function getEffectiveFrequency(
  cm: Pick<TreasuryCommitment, 'recurrenceFrequency' | 'isRecurringMonthly'>
): TreasuryCommitmentRecurrence {
  if (cm.recurrenceFrequency) return cm.recurrenceFrequency;
  if (cm.isRecurringMonthly) return 'MENSUAL';
  return 'UNICO';
}

function parseYmdDayNumber(ymd?: string): number | null {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return null;
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return Math.floor(Date.UTC(y, m - 1, d) / (1000 * 60 * 60 * 24));
}

export function diffDaysBetweenYMD(a?: string, b?: string): number | null {
  const da = parseYmdDayNumber(a);
  const db = parseYmdDayNumber(b);
  if (da === null || db === null) return null;
  return Math.abs(da - db);
}

export function isExcludedFromRegularPayrollDedup(
  cm: Pick<TreasuryCommitment, 'title'>
): boolean {
  const normTitle = normalizePayrollKeyText(cm.title);
  if (!normTitle) return false;
  const tokens = normTitle.split(' ');
  return NON_SALARY_EXCLUDED_KEYWORDS.some((kw) =>
    tokens.some((t) => t === kw || (kw.length >= 5 && t.startsWith(kw)))
  );
}

export function extractWorkerNameTokens(
  cm: Pick<TreasuryCommitment, 'title' | 'workerName'>
): string[] {
  const fromWorker = normalizePayrollKeyText(cm.workerName)
    .split(' ')
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !GENERIC_FILLER_TOKENS.has(t));
  if (fromWorker.length > 0) {
    return Array.from(new Set(fromWorker));
  }

  const fromTitle = normalizePayrollKeyText(cm.title)
    .split(' ')
    .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !PAYROLL_TITLE_STOPWORDS.has(t));
  return Array.from(new Set(fromTitle));
}

function getDistinctiveTokens(tokens: string[]): string[] {
  return tokens.filter((t) => t.length >= 3);
}

const EXPLICIT_PAYROLL_KEYWORDS = new Set([
  'sueldo',
  'sueldos',
  'salario',
  'salarios',
  'semana',
  'semanal',
  'quincena',
  'quincenal',
  'nomina',
  'nominas',
]);

function hasExplicitPayrollKeyword(cm: Pick<TreasuryCommitment, 'title'>): boolean {
  const tokens = normalizePayrollKeyText(cm.title).split(' ');
  return tokens.some((t) => EXPLICIT_PAYROLL_KEYWORDS.has(t));
}

function isPayrollCandidate(
  cm: Pick<TreasuryCommitment, 'category' | 'title'>
): boolean {
  if (isExcludedFromRegularPayrollDedup(cm)) return false;
  return cm.category === 'NOMINA_SUELDOS' || hasExplicitPayrollKeyword(cm);
}

function collectMultiTokenWorkerSets(
  commitments: Array<Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>>
): string[][] {
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const cm of commitments) {
    if (!isPayrollCandidate(cm)) continue;
    const tokens = getDistinctiveTokens(extractWorkerNameTokens(cm));
    if (tokens.length < 2) continue;
    const key = [...tokens].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tokens);
  }
  return result;
}

function isFirstNameAmbiguous(
  singleToken: string,
  multiTokenWorkerSets: string[][]
): boolean {
  if (multiTokenWorkerSets.length <= 1) return false;
  const matchingWorkers = multiTokenWorkerSets.filter((set) => set[0] === singleToken);
  return matchingWorkers.length > 1;
}

export function doWorkerTokenListsMatch(
  rawTokensA: string[],
  rawTokensB: string[],
  multiTokenWorkerSets: string[][] = []
): boolean {
  const a = getDistinctiveTokens(rawTokensA);
  const b = getDistinctiveTokens(rawTokensB);
  if (a.length === 0 || b.length === 0) return false;

  const setA = new Set(a);
  const setB = new Set(b);
  const shared = a.filter((t) => setB.has(t));
  if (shared.length === 0) return false;

  // Exact match
  if (a.length === b.length && shared.length === a.length) return true;

  // Both have >= 2 tokens: require at least 2 matching tokens to avoid merging "Juan Perez" and "Juan Gomez"
  if (a.length >= 2 && b.length >= 2) {
    return shared.length >= 2;
  }

  // One side has a single distinctive token (e.g. "SEMANA PETER" vs "Peter Isdael")
  const single = a.length === 1 ? a[0] : b[0];
  const full = a.length === 1 ? b : a;
  if (!full.includes(single)) return false;

  // Only allow first-name or clear token match when not ambiguous among multiple workers
  if (single !== full[0] && !setA.has(full[0]) && !setB.has(full[0])) {
    // Allow matching when full has >= 2 tokens and no other worker shares that token
    const matchingAny = multiTokenWorkerSets.filter((set) => set.includes(single));
    if (matchingAny.length > 1) return false;
    return true;
  }

  return !isFirstNameAmbiguous(single, multiTokenWorkerSets);
}

export function areSamePayrollCommitment(
  a: Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>,
  b: Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>,
  allCommitments?: Array<Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>>
): boolean {
  if (!isPayrollCandidate(a) || !isPayrollCandidate(b)) return false;
  // Require at least one record to be NOMINA_SUELDOS (or both to carry explicit payroll keywords)
  if (
    a.category !== 'NOMINA_SUELDOS' &&
    b.category !== 'NOMINA_SUELDOS' &&
    !(hasExplicitPayrollKeyword(a) && hasExplicitPayrollKeyword(b))
  ) {
    return false;
  }

  const tokensA = extractWorkerNameTokens(a);
  const tokensB = extractWorkerNameTokens(b);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const multiSets = allCommitments ? collectMultiTokenWorkerSets(allCommitments) : [];
  return doWorkerTokenListsMatch(tokensA, tokensB, multiSets);
}

export function areSamePeriodForCommitments(
  a: Pick<TreasuryCommitment, 'dueDate' | 'recurrenceFrequency' | 'isRecurringMonthly' | 'category'>,
  b: Pick<TreasuryCommitment, 'dueDate' | 'recurrenceFrequency' | 'isRecurringMonthly' | 'category'>
): boolean {
  const dueA = (a.dueDate || '').slice(0, 10);
  const dueB = (b.dueDate || '').slice(0, 10);
  if (dueA && dueB && dueA === dueB) return true;

  const diff = diffDaysBetweenYMD(dueA, dueB);
  if (diff === null) return false;

  const freqA = getEffectiveFrequency(a);
  const freqB = getEffectiveFrequency(b);

  if (freqA === 'DIARIO' || freqB === 'DIARIO') {
    return dueA === dueB;
  }
  if (freqA === 'SEMANAL' || freqB === 'SEMANAL') {
    return diff <= 5;
  }
  if (freqA === 'QUINCENAL' || freqB === 'QUINCENAL') {
    return diff <= 11;
  }
  if (freqA === 'MENSUAL' || freqB === 'MENSUAL') {
    return dueA.slice(0, 7) === dueB.slice(0, 7);
  }
  if (a.category === 'NOMINA_SUELDOS' && b.category === 'NOMINA_SUELDOS') {
    return diff <= 6;
  }
  return false;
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

export function getPayrollSeriesKey(
  cm: TreasuryCommitment,
  allCommitments?: TreasuryCommitment[]
): string {
  if (allCommitments && cm.category === 'NOMINA_SUELDOS' && !isExcludedFromRegularPayrollDedup(cm)) {
    const tokens = getDistinctiveTokens(extractWorkerNameTokens(cm));
    if (tokens.length > 0) {
      const multiSets = collectMultiTokenWorkerSets(allCommitments);
      if (tokens.length >= 2) {
        return `worker:${[...tokens].sort().join('_')}`;
      }
      const single = tokens[0];
      if (!isFirstNameAmbiguous(single, multiSets)) {
        const matchedFull = multiSets.find((s) => s[0] === single || s.includes(single));
        if (matchedFull && (matchedFull[0] === single || multiSets.filter((s) => s.includes(single)).length === 1)) {
          return `worker:${[...matchedFull].sort().join('_')}`;
        }
        return `worker:${single}`;
      }
    }
  }
  if (cm.recurrenceGroupId) {
    return `grp:${cm.recurrenceGroupId}`;
  }
  const freq: TreasuryCommitmentRecurrence =
    cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
  const subject = normalizePayrollKeyText(cm.workerName || cm.title);
  return `legacy:${subject}:${freq}`;
}

export function areCommitmentsEquivalent(
  a: Pick<
    TreasuryCommitment,
    | 'category'
    | 'title'
    | 'workerName'
    | 'linkedPurchaseOrderId'
    | 'recurrenceFrequency'
    | 'isRecurringMonthly'
    | 'dueDate'
  >,
  b: Pick<
    TreasuryCommitment,
    | 'category'
    | 'title'
    | 'workerName'
    | 'linkedPurchaseOrderId'
    | 'recurrenceFrequency'
    | 'isRecurringMonthly'
    | 'dueDate'
  >,
  allCommitments?: Array<Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>>
): boolean {
  if (
    a.linkedPurchaseOrderId &&
    b.linkedPurchaseOrderId &&
    a.linkedPurchaseOrderId === b.linkedPurchaseOrderId
  ) {
    return true;
  }

  if (areSamePayrollCommitment(a, b, allCommitments)) {
    return true;
  }

  const normTitleA = normalizePayrollKeyText(a.title);
  const normTitleB = normalizePayrollKeyText(b.title);
  const normWorkerA = normalizePayrollKeyText(a.workerName);
  const normWorkerB = normalizePayrollKeyText(b.workerName);

  if (
    a.category === b.category &&
    normTitleA &&
    normTitleA === normTitleB &&
    normWorkerA === normWorkerB
  ) {
    return true;
  }

  return false;
}

export function findMatchingUnpaidCommitment(
  existingList: TreasuryCommitment[],
  candidate: Pick<
    TreasuryCommitment,
    | 'title'
    | 'workerName'
    | 'category'
    | 'dueDate'
    | 'linkedPurchaseOrderId'
    | 'recurrenceFrequency'
    | 'isRecurringMonthly'
  >,
  options?: { excludeId?: string }
): TreasuryCommitment | null {
  const allForContext: Array<Pick<TreasuryCommitment, 'category' | 'title' | 'workerName'>> = [
    ...existingList,
    candidate,
  ];
  const candFreq = getEffectiveFrequency(candidate);

  for (const existing of existingList) {
    if (existing.isPaid) continue;
    if (options?.excludeId && existing.id === options.excludeId) continue;

    // 1. Same linked purchase order
    if (
      candidate.linkedPurchaseOrderId &&
      existing.linkedPurchaseOrderId &&
      candidate.linkedPurchaseOrderId === existing.linkedPurchaseOrderId
    ) {
      return existing;
    }

    // 2. Same regular payroll worker (e.g., "SUELDO" Peter Isdael vs "SEMANA PETER")
    if (areSamePayrollCommitment(existing, candidate, allForContext)) {
      const existingFreq = getEffectiveFrequency(existing);
      if (
        (candFreq !== 'UNICO' && existingFreq !== 'UNICO') ||
        areSamePeriodForCommitments(existing, candidate)
      ) {
        return existing;
      }
      // Even if one is UNICO and one is recurring in same month/upcoming, consider it duplicate
      const diff = diffDaysBetweenYMD(existing.dueDate, candidate.dueDate);
      if (diff !== null && diff <= 14) {
        return existing;
      }
    }

    // 3. Same category + normalized title + normalized workerName
    const normTitleA = normalizePayrollKeyText(existing.title);
    const normTitleB = normalizePayrollKeyText(candidate.title);
    const normWorkerA = normalizePayrollKeyText(existing.workerName);
    const normWorkerB = normalizePayrollKeyText(candidate.workerName);

    if (
      existing.category === candidate.category &&
      normTitleA &&
      normTitleA === normTitleB &&
      normWorkerA === normWorkerB
    ) {
      const existingFreq = getEffectiveFrequency(existing);
      if (
        (candFreq !== 'UNICO' && existingFreq !== 'UNICO') ||
        areSamePeriodForCommitments(existing, candidate)
      ) {
        return existing;
      }
    }
  }

  return null;
}

export interface TreasuryDeduplicationResult {
  cleanedList: TreasuryCommitment[];
  loserIds: string[];
  mergedWinners: TreasuryCommitment[];
  deactivatedSiblingIds: string[];
  relinkMap: Record<string, string>; // loserId -> winnerId
}

function scoreCommitmentForKeep(
  cm: TreasuryCommitment,
  linkedExpenseCommitmentIds: Set<string>
): number {
  let score = 0;
  if ((Number(cm.advancesTotalUSD) || 0) > 0.009) score += 1000;
  if (linkedExpenseCommitmentIds.has(cm.id)) score += 500;
  if ((Number(cm.reservedUSD) || 0) > 0.009) score += 200;
  const workerLen = (cm.workerName || '').trim().length;
  if (workerLen > 0) score += 100 + Math.min(40, workerLen);
  const freq = getEffectiveFrequency(cm);
  if (freq !== 'UNICO' && cm.recurrenceActive !== false) score += 50;
  if (cm.linkedPurchaseOrderId) score += 40;
  if ((Number(cm.amountUSD) || 0) > 0) score += 20;
  return score;
}

function mergeTwoCommitments(
  winner: TreasuryCommitment,
  loser: TreasuryCommitment
): TreasuryCommitment {
  const bestWorkerName =
    (winner.workerName || '').trim().length >= (loser.workerName || '').trim().length
      ? winner.workerName
      : loser.workerName;

  const winnerNotes = (winner.notes || '').trim();
  const loserNotes = (loser.notes || '').trim();
  const mergedNotes =
    loserNotes && !winnerNotes.toLowerCase().includes(loserNotes.toLowerCase())
      ? winnerNotes
        ? `${winnerNotes} | ${loserNotes}`
        : loserNotes
      : winnerNotes || undefined;

  const mergedReservedUSD = Math.min(
    Math.max(0, Number(winner.amountUSD) || 0),
    Math.max(Number(winner.reservedUSD) || 0, Number(loser.reservedUSD) || 0)
  );

  const winnerFreq = getEffectiveFrequency(winner);
  const loserFreq = getEffectiveFrequency(loser);
  const keepLoserRecurrence = winnerFreq === 'UNICO' && loserFreq !== 'UNICO' && loser.recurrenceActive !== false;

  return {
    ...winner,
    workerName: bestWorkerName?.trim() || undefined,
    notes: mergedNotes,
    reservedUSD: Math.round(mergedReservedUSD * 100) / 100,
    ...(keepLoserRecurrence
      ? {
          isRecurringMonthly: loserFreq === 'MENSUAL',
          recurrenceFrequency: loserFreq,
          recurrenceMode: loser.recurrenceMode || 'PROGRESIVO',
          recurrenceGroupId: winner.recurrenceGroupId || loser.recurrenceGroupId,
          recurrenceDayOfWeek: loser.recurrenceDayOfWeek,
          recurrenceActive: true,
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Detecta y fusiona compromisos IMPAGOS duplicados (ej: "SUELDO" de Peter Isdael y "SEMANA PETER",
 * u otros gastos fijos repetidos en el mismo período), preservando vales/reservas/gastos vinculados
 * y desactivando la recurrencia de la serie duplicada para que nunca vuelva a regenerarse.
 */
export function deduplicateTreasuryCommitments(
  commitments: TreasuryCommitment[],
  linkedExpenseCommitmentIds: Set<string> = new Set()
): TreasuryDeduplicationResult {
  const unpaid = commitments.filter((cm) => !cm.isPaid);
  if (unpaid.length < 2) {
    return {
      cleanedList: commitments,
      loserIds: [],
      mergedWinners: [],
      deactivatedSiblingIds: [],
      relinkMap: {},
    };
  }

  // Union-Find over unpaid commitments
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let curr = id;
    while (parent.get(curr) !== curr) {
      curr = parent.get(curr)!;
    }
    let node = id;
    while (parent.get(node) !== curr) {
      const next = parent.get(node)!;
      parent.set(node, curr);
      node = next;
    }
    return curr;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  unpaid.forEach((cm) => parent.set(cm.id, cm.id));

  for (let i = 0; i < unpaid.length; i += 1) {
    const a = unpaid[i];
    for (let j = i + 1; j < unpaid.length; j += 1) {
      const b = unpaid[j];

      // Never auto-merge two items that both hold real recorded advances
      if ((Number(a.advancesTotalUSD) || 0) > 0.009 && (Number(b.advancesTotalUSD) || 0) > 0.009) {
        continue;
      }

      const sameGroup =
        Boolean(a.recurrenceGroupId) &&
        Boolean(b.recurrenceGroupId) &&
        a.recurrenceGroupId === b.recurrenceGroupId;

      // Case 1: Same linked purchase order (unpaid)
      if (
        a.linkedPurchaseOrderId &&
        b.linkedPurchaseOrderId &&
        a.linkedPurchaseOrderId === b.linkedPurchaseOrderId
      ) {
        union(a.id, b.id);
        continue;
      }

      // Case 2: Regular payroll for the same worker (e.g. "SUELDO" Peter Isdael & "SEMANA PETER")
      if (areSamePayrollCommitment(a, b, commitments)) {
        if (!sameGroup || areSamePeriodForCommitments(a, b)) {
          union(a.id, b.id);
          continue;
        }
      }

      // Case 3: Exact same category + normalized title + normalized workerName in the same period
      const normTitleA = normalizePayrollKeyText(a.title);
      const normTitleB = normalizePayrollKeyText(b.title);
      const normWorkerA = normalizePayrollKeyText(a.workerName);
      const normWorkerB = normalizePayrollKeyText(b.workerName);
      if (
        a.category === b.category &&
        normTitleA &&
        normTitleA === normTitleB &&
        normWorkerA === normWorkerB
      ) {
        if (!sameGroup || areSamePeriodForCommitments(a, b)) {
          union(a.id, b.id);
        }
      }
    }
  }

  const clusters = new Map<string, TreasuryCommitment[]>();
  unpaid.forEach((cm) => {
    const root = find(cm.id);
    const list = clusters.get(root) || [];
    list.push(cm);
    clusters.set(root, list);
  });

  const loserIds: string[] = [];
  const loserIdSet = new Set<string>();
  const deactivatedGroupIds = new Set<string>();
  const mergedWinnerMap = new Map<string, TreasuryCommitment>();
  const relinkMap: Record<string, string> = {};

  clusters.forEach((items) => {
    if (items.length < 2) return;

    const sorted = [...items].sort((a, b) => {
      const scoreDiff =
        scoreCommitmentForKeep(b, linkedExpenseCommitmentIds) -
        scoreCommitmentForKeep(a, linkedExpenseCommitmentIds);
      if (scoreDiff !== 0) return scoreDiff;
      const createdDiff = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });

    let winner = sorted[0];
    const winnerGroupId = winner.recurrenceGroupId;
    let changed = false;

    for (let i = 1; i < sorted.length; i += 1) {
      const loser = sorted[i];
      // Do not merge if winner now has advances and loser also has advances
      if (
        (Number(winner.advancesTotalUSD) || 0) > 0.009 &&
        (Number(loser.advancesTotalUSD) || 0) > 0.009
      ) {
        continue;
      }

      const nextWinner = mergeTwoCommitments(winner, loser);
      if (
        nextWinner.workerName !== winner.workerName ||
        nextWinner.notes !== winner.notes ||
        nextWinner.reservedUSD !== winner.reservedUSD ||
        nextWinner.recurrenceGroupId !== winner.recurrenceGroupId ||
        nextWinner.recurrenceFrequency !== winner.recurrenceFrequency
      ) {
        changed = true;
      }
      winner = nextWinner;

      loserIds.push(loser.id);
      loserIdSet.add(loser.id);
      relinkMap[loser.id] = winner.id;

      if (loser.recurrenceGroupId && loser.recurrenceGroupId !== (winner.recurrenceGroupId || winnerGroupId)) {
        deactivatedGroupIds.add(loser.recurrenceGroupId);
      }
    }

    if (changed || loserIds.some((id) => relinkMap[id] === winner.id)) {
      mergedWinnerMap.set(winner.id, winner);
    }
  });

  if (loserIds.length === 0) {
    return {
      cleanedList: commitments,
      loserIds: [],
      mergedWinners: [],
      deactivatedSiblingIds: [],
      relinkMap: {},
    };
  }

  const deactivatedSiblingIds: string[] = [];
  const mergedWinners = Array.from(mergedWinnerMap.values());
  const nowIso = new Date().toISOString();

  const cleanedList = commitments
    .filter((cm) => !loserIdSet.has(cm.id))
    .map((cm) => {
      const merged = mergedWinnerMap.get(cm.id);
      if (merged) return merged;
      if (
        cm.recurrenceGroupId &&
        deactivatedGroupIds.has(cm.recurrenceGroupId) &&
        cm.recurrenceActive !== false
      ) {
        deactivatedSiblingIds.push(cm.id);
        return {
          ...cm,
          recurrenceActive: false,
          updatedAt: nowIso,
        };
      }
      return cm;
    });

  return {
    cleanedList,
    loserIds,
    mergedWinners,
    deactivatedSiblingIds,
    relinkMap,
  };
}

/**
 * Para gastos fijos de nómina que se repiten periódicamente (semanal/quincenal/mensual),
 * selecciona únicamente UNA ocurrencia impaga activa por cada serie de nómina (agrupando también
 * registros duplicados del mismo trabajador como "SUELDO" y "SEMANA PETER").
 */
export function selectActiveRecurringPayrollIds(
  commitments: TreasuryCommitment[],
  todayYMD: string
): Set<string> {
  const activeIds = new Set<string>();
  const seriesMap = new Map<string, TreasuryCommitment[]>();

  commitments.forEach((cm) => {
    if (!isRecurringPayrollCommitment(cm)) return;
    const key = getPayrollSeriesKey(cm, commitments);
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
