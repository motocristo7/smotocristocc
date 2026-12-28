import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DebtPriority,
  TreasuryAccount,
  TreasuryAccountGroup,
  TreasuryCommitment,
  TreasuryCommitmentPaymentCurrency,
  TreasuryCommitmentRateType,
  TreasuryCommitmentRecurrence,
  TreasuryCommitmentRecurrenceMode,
  TreasuryDebt,
  TreasuryMovement,
} from '../../types';
import { formatBs, formatUSD } from '../../utils/whatsapp';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  EyeOff,
  HandCoins,
  Link2,
  Pencil,
  PieChart,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

interface PersonalTreasurySectionProps {
  showBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

type FinancePeriodFilter = 'THIS_MONTH' | 'PREV_MONTH' | 'LAST_30_DAYS' | 'ALL';

const DEFAULT_PERSONAL_INCOME_CATEGORIES = [
  'Otros Negocios',
  'Trabajo Independiente',
  'Ventas Personales',
  'Alquiler / Rentas',
  'Inversiones / Intereses',
  'Remesas / Ayuda Familiar',
  'Préstamo Recibido',
  'Otros Ingresos Externos',
];

const EXTERNAL_INCOME_SOURCE_PRESETS: Array<{ label: string; category: string }> = [
  { label: 'Otro Negocio', category: 'Otros Negocios' },
  { label: 'Trabajo Independiente / Freelance', category: 'Trabajo Independiente' },
  { label: 'Alquiler / Renta', category: 'Alquiler / Rentas' },
  { label: 'Venta Personal', category: 'Ventas Personales' },
  { label: 'Inversión / Intereses', category: 'Inversiones / Intereses' },
  { label: 'Remesa / Familiar', category: 'Remesas / Ayuda Familiar' },
  { label: 'Préstamo Recibido', category: 'Préstamo Recibido' },
];

const DEFAULT_PERSONAL_EXPENSE_CATEGORIES = [
  'Alimentación / Mercado',
  'Transporte / Gasolina',
  'Salud / Farmacia',
  'Vivienda / Hogar',
  'Servicios / Teléfono / Internet',
  'Familia / Hijos',
  'Entretenimiento / Salidas',
  'Ropa / Compras Personales',
  'Ahorro / Inversión',
  'Otros Gastos Personales',
];

const getLocalTodayYMD = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const getLocalMonthYM = (offsetMonths = 0): string => {
  const d = new Date();
  d.setMonth(d.getMonth() + offsetMonths);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getDaysAgoYMD = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const normalizeMatchText = (value: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const formatNativeBalance = (acc: TreasuryAccount): string => {
  const val = Number(acc.nativeBalance) || 0;
  if (acc.currency === 'BS') return formatBs(val);
  if (acc.currency === 'USDT') {
    return `${val.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} USDT`;
  }
  return formatUSD(val);
};

const GROUP_LABELS: Record<TreasuryAccountGroup, string> = {
  EFECTIVO: 'Efectivo',
  BANCO_NACIONAL: 'Banco Nacional',
  BILLETERA_DIVISAS: 'Billetera / Divisas',
};

const PERSONAL_KIND_LABEL: Record<string, string> = {
  NOMINA_RECIBIDA: 'Sueldo / Nómina cobrada',
  VALE_RECIBIDO: 'Vale recibido del negocio',
  PRESTAMO_A_NEGOCIO: 'Pago al negocio (Deuda)',
  COBRO_DEUDA_NEGOCIO: 'Reembolso de deuda',
  INGRESO_PERSONAL: 'Ingreso externo (fuera del negocio)',
  RETIRO_PERSONAL: 'Gasto / Retiro personal',
};

interface DerivedBusinessVale {
  valeKey: string;
  expenseId?: string;
  movementId?: string;
  date: string;
  amountUSD: number;
  amountBs: number;
  bcvRate: number;
  beneficiary: string;
  description: string;
  category: string;
  sourceAccountId?: string;
  sourceAccountName?: string;
  reference?: string;
  notes?: string;
  commitmentTitle?: string;
  matchesOwner: boolean;
  syncedPersonalMovement?: TreasuryMovement;
  isDismissed: boolean;
}

export const PersonalTreasurySection: React.FC<PersonalTreasurySectionProps> = ({
  showBanner,
}) => {
  const {
    currentUser,
    settings,
    updateSettings,
    treasuryAccounts,
    personalAccounts,
    treasuryMovements,
    personalMovements,
    expenses,
    treasuryCommitments,
    treasuryDebts,
    expenseCategories,
    personalAccountsTotalUSD,
    personalAccountsTotalBs,
    addTreasuryAccount,
    updateTreasuryAccount,
    deleteTreasuryAccount,
    addTreasuryCommitment,
    updateTreasuryCommitment,
    deleteTreasuryCommitment,
    findDuplicateTreasuryCommitment,
    updateTreasuryMovement,
    deleteTreasuryMovement,
    recordPersonalPayrollPayment,
    updatePersonalPayrollPayment,
    recordBusinessPaymentFromPersonalAccount,
    recordPersonalDirectMovement,
    syncBusinessValeToPersonalAccount,
    recordValeFromBusinessToPersonalAccount,
    recordDebtPayment,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const todayStr = getLocalTodayYMD();

  // --- Merged Personal Categories ---
  const personalIncomeCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    [...DEFAULT_PERSONAL_INCOME_CATEGORIES, ...(settings.personalIncomeCategories || [])].forEach(
      (cat) => {
        const clean = (cat || '').trim();
        if (!clean) return;
        const low = clean.toLowerCase();
        if (!seen.has(low)) {
          seen.add(low);
          list.push(clean);
        }
      }
    );
    return list;
  }, [settings.personalIncomeCategories]);

  const personalExpenseCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    [...DEFAULT_PERSONAL_EXPENSE_CATEGORIES, ...(settings.personalExpenseCategories || [])].forEach(
      (cat) => {
        const clean = (cat || '').trim();
        if (!clean) return;
        const low = clean.toLowerCase();
        if (!seen.has(low)) {
          seen.add(low);
          list.push(clean);
        }
      }
    );
    return list;
  }, [settings.personalExpenseCategories]);

  // --- Owner Name Aliases for Matching Business Vales ---
  const effectiveOwnerAliases = useMemo(() => {
    const configured = (settings.personalOwnerAliases || [])
      .map((s) => s.trim())
      .filter(Boolean);
    if (configured.length > 0) return configured;

    const derived: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (val?: string) => {
      const clean = (val || '').trim();
      if (!clean) return;
      const norm = normalizeMatchText(clean);
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      derived.push(clean);
    };

    personalAccounts.forEach((acc) => pushUnique(acc.ownerName));
    if (
      currentUser?.name &&
      !['administrador', 'admin'].includes(normalizeMatchText(currentUser.name))
    ) {
      pushUnique(currentUser.name);
    }
    if (derived.length === 0) {
      pushUnique('Dueño');
    }
    return derived;
  }, [settings.personalOwnerAliases, personalAccounts, currentUser]);

  // --- Personal Finance Control Analytics ---
  const [financePeriod, setFinancePeriod] = useState<FinancePeriodFilter>('THIS_MONTH');
  const [showBreakdown, setShowBreakdown] = useState(true);

  const personalFinanceStats = useMemo(() => {
    const thisMonthYM = getLocalMonthYM(0);
    const prevMonthYM = getLocalMonthYM(-1);
    const thirtyDaysAgo = getDaysAgoYMD(30);

    const inPeriod = (dateStr: string) => {
      const d = (dateStr || '').slice(0, 10);
      if (financePeriod === 'ALL') return true;
      if (financePeriod === 'THIS_MONTH') return d.slice(0, 7) === thisMonthYM;
      if (financePeriod === 'PREV_MONTH') return d.slice(0, 7) === prevMonthYM;
      return d >= thirtyDaysAgo;
    };

    let payrollUSD = 0;
    let payrollCount = 0;
    let valesUSD = 0;
    let valesCount = 0;
    let externalIncomeUSD = 0;
    let externalIncomeCount = 0;
    let personalExpenseUSD = 0;
    let personalExpenseCount = 0;
    let bizLoanUSD = 0;
    let bizReimbursementUSD = 0;

    const incomeBuckets = new Map<string, { label: string; usd: number; count: number }>();
    const expenseBuckets = new Map<string, { label: string; usd: number; count: number }>();

    personalMovements.forEach((mv) => {
      if (!inPeriod(mv.date || mv.createdAt)) return;
      const amt = Number(mv.amountUSD) || 0;
      if (amt <= 0) return;

      const kind = mv.personalMovementKind;

      if (mv.type === 'INGRESO') {
        if (kind === 'COBRO_DEUDA_NEGOCIO') {
          bizReimbursementUSD += amt;
          return;
        }
        if (kind === 'NOMINA_RECIBIDA') {
          payrollUSD += amt;
          payrollCount += 1;
          const key = 'Sueldo / Nómina del Negocio';
          const cur = incomeBuckets.get(key) || { label: key, usd: 0, count: 0 };
          cur.usd += amt;
          cur.count += 1;
          incomeBuckets.set(key, cur);
          return;
        }
        if (kind === 'VALE_RECIBIDO') {
          valesUSD += amt;
          valesCount += 1;
          const key = 'Vales recibidos del Negocio';
          const cur = incomeBuckets.get(key) || { label: key, usd: 0, count: 0 };
          cur.usd += amt;
          cur.count += 1;
          incomeBuckets.set(key, cur);
          return;
        }

        externalIncomeUSD += amt;
        externalIncomeCount += 1;
        const label =
          (mv.incomeSource || '').trim() || (mv.category || '').trim() || 'Otros Ingresos';
        const cur = incomeBuckets.get(label) || { label, usd: 0, count: 0 };
        cur.usd += amt;
        cur.count += 1;
        incomeBuckets.set(label, cur);
      } else {
        if (kind === 'PRESTAMO_A_NEGOCIO') {
          bizLoanUSD += amt;
          return;
        }
        personalExpenseUSD += amt;
        personalExpenseCount += 1;
        const label = (mv.category || '').trim() || 'Otros Gastos Personales';
        const cur = expenseBuckets.get(label) || { label, usd: 0, count: 0 };
        cur.usd += amt;
        cur.count += 1;
        expenseBuckets.set(label, cur);
      }
    });

    const businessIncomeUSD = Math.round((payrollUSD + valesUSD) * 100) / 100;
    const totalPersonalIncomeUSD = Math.round((businessIncomeUSD + externalIncomeUSD) * 100) / 100;
    const roundedExpensesUSD = Math.round(personalExpenseUSD * 100) / 100;
    const netFlowUSD = Math.round((totalPersonalIncomeUSD - roundedExpensesUSD) * 100) / 100;

    return {
      payrollUSD: Math.round(payrollUSD * 100) / 100,
      payrollCount,
      valesUSD: Math.round(valesUSD * 100) / 100,
      valesCount,
      businessIncomeUSD,
      externalIncomeUSD: Math.round(externalIncomeUSD * 100) / 100,
      externalIncomeCount,
      totalPersonalIncomeUSD,
      personalExpenseUSD: roundedExpensesUSD,
      personalExpenseCount,
      netFlowUSD,
      bizLoanUSD: Math.round(bizLoanUSD * 100) / 100,
      bizReimbursementUSD: Math.round(bizReimbursementUSD * 100) / 100,
      incomeBreakdown: Array.from(incomeBuckets.values()).sort((a, b) => b.usd - a.usd),
      expenseBreakdown: Array.from(expenseBuckets.values()).sort((a, b) => b.usd - a.usd),
    };
  }, [personalMovements, financePeriod]);

  // --- Connected Business Vales Extraction & Deduplication ---
  const [newAliasInput, setNewAliasInput] = useState('');
  const [valesViewScope, setValesViewScope] = useState<'MINE' | 'ALL'>('MINE');
  const [showDismissedVales, setShowDismissedVales] = useState(false);
  const [valeTargetAccountId, setValeTargetAccountId] = useState('');

  const businessVales = useMemo<DerivedBusinessVale[]>(() => {
    const dismissedSet = new Set(settings.dismissedPersonalValeKeys || []);
    const normAliases = effectiveOwnerAliases.map(normalizeMatchText).filter(Boolean);

    const list: DerivedBusinessVale[] = [];
    const seenMovIds = new Set<string>();
    const seenExpIds = new Set<string>();

    const checkMatchesOwner = (haystackParts: (string | undefined)[]) => {
      if (normAliases.length === 0) return false;
      const haystack = normalizeMatchText(haystackParts.filter(Boolean).join(' '));
      return normAliases.some((alias) => haystack.includes(alias));
    };

    const findSyncedPersonalMovement = (expId?: string, movId?: string) => {
      return personalMovements.find(
        (pm) =>
          (expId && pm.linkedValeExpenseId === expId) ||
          (movId && pm.linkedValeMovementId === movId)
      );
    };

    // 1. Scan business expenses flagged as vale / adelanto
    expenses.forEach((ex) => {
      const isVale =
        Boolean(ex.isSalaryAdvance) ||
        /vale|adelanto/i.test(ex.category || '') ||
        /vale\s*\/\s*adelanto/i.test(ex.description || '');
      if (!isVale) return;

      seenExpIds.add(ex.id);
      if (ex.treasuryMovementId) seenMovIds.add(ex.treasuryMovementId);

      const cmt = ex.linkedCommitmentId
        ? treasuryCommitments.find((c) => c.id === ex.linkedCommitmentId)
        : undefined;
      const srcAcc = ex.treasuryAccountId
        ? treasuryAccounts.find((a) => a.id === ex.treasuryAccountId)
        : undefined;
      const beneficiary = (ex.beneficiary || cmt?.workerName || '').trim();
      const valeKey = `exp:${ex.id}`;

      list.push({
        valeKey,
        expenseId: ex.id,
        movementId: ex.treasuryMovementId || undefined,
        date: ex.date || ex.createdAt?.slice(0, 10) || todayStr,
        amountUSD: Number(ex.amountUSD) || 0,
        amountBs: Number(ex.amountBs) || (Number(ex.amountUSD) || 0) * (ex.bcvRate || bcvRate),
        bcvRate: ex.bcvRate || bcvRate,
        beneficiary,
        description: ex.description || 'Vale / Adelanto',
        category: ex.category || 'Vales / Adelantos de Sueldo',
        sourceAccountId: ex.treasuryAccountId,
        sourceAccountName: srcAcc?.name || ex.paymentMethod,
        reference: ex.reference,
        notes: ex.notes,
        commitmentTitle: ex.linkedCommitmentTitle || cmt?.title,
        matchesOwner: checkMatchesOwner([
          beneficiary,
          ex.description,
          ex.linkedCommitmentTitle,
          cmt?.workerName,
          cmt?.title,
        ]),
        syncedPersonalMovement: findSyncedPersonalMovement(ex.id, ex.treasuryMovementId),
        isDismissed: dismissedSet.has(valeKey),
      });
    });

    // 2. Scan standalone business treasury movements not linked to an already-included expense
    treasuryMovements.forEach((mv) => {
      if (mv.isPersonalMovement || mv.type !== 'GASTO') return;
      if (seenMovIds.has(mv.id)) return;
      if (mv.expenseId && seenExpIds.has(mv.expenseId)) return;

      const isVale =
        Boolean(mv.salaryAdvanceCommitmentId) ||
        /vale|adelanto/i.test(mv.category || '') ||
        /vale\s*\/\s*adelanto/i.test(mv.description || '');
      if (!isVale) return;

      const cmt = mv.salaryAdvanceCommitmentId
        ? treasuryCommitments.find((c) => c.id === mv.salaryAdvanceCommitmentId)
        : undefined;
      const valeKey = `mov:${mv.id}`;
      const beneficiary = (cmt?.workerName || '').trim();

      list.push({
        valeKey,
        expenseId: mv.expenseId || undefined,
        movementId: mv.id,
        date: mv.date || mv.createdAt?.slice(0, 10) || todayStr,
        amountUSD: Number(mv.amountUSD) || 0,
        amountBs: Number(mv.amountBs) || (Number(mv.amountUSD) || 0) * (mv.bcvRate || bcvRate),
        bcvRate: mv.bcvRate || bcvRate,
        beneficiary,
        description: mv.description || 'Vale de Tesorería',
        category: mv.category || 'Vales / Adelantos de Sueldo',
        sourceAccountId: mv.accountId,
        sourceAccountName: mv.accountName,
        reference: mv.reference,
        notes: mv.notes,
        commitmentTitle: cmt?.title,
        matchesOwner: checkMatchesOwner([
          beneficiary,
          mv.description,
          mv.notes,
          cmt?.workerName,
          cmt?.title,
        ]),
        syncedPersonalMovement: findSyncedPersonalMovement(mv.expenseId, mv.id),
        isDismissed: dismissedSet.has(valeKey),
      });
    });

    return list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [
    expenses,
    treasuryMovements,
    treasuryCommitments,
    treasuryAccounts,
    personalMovements,
    effectiveOwnerAliases,
    settings.dismissedPersonalValeKeys,
    bcvRate,
    todayStr,
  ]);

  const ownerValesCount = useMemo(
    () => businessVales.filter((v) => v.matchesOwner && !v.isDismissed).length,
    [businessVales]
  );

  const pendingOwnerValesCount = useMemo(
    () =>
      businessVales.filter(
        (v) => v.matchesOwner && !v.syncedPersonalMovement && !v.isDismissed
      ).length,
    [businessVales]
  );

  const dismissedValesCount = useMemo(
    () => businessVales.filter((v) => v.isDismissed).length,
    [businessVales]
  );

  const visibleBusinessVales = useMemo(() => {
    return businessVales.filter((v) => {
      if (valesViewScope === 'MINE' && !v.matchesOwner) return false;
      if (!showDismissedVales && v.isDismissed) return false;
      return true;
    });
  }, [businessVales, valesViewScope, showDismissedVales]);

  const handleAddOwnerAlias = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAliasInput.trim();
    if (!clean) return;
    const norm = normalizeMatchText(clean);
    if (effectiveOwnerAliases.some((a) => normalizeMatchText(a) === norm)) {
      setNewAliasInput('');
      return;
    }
    const nextAliases = [...effectiveOwnerAliases, clean];
    updateSettings({ personalOwnerAliases: nextAliases });
    setNewAliasInput('');
    showBanner('success', `Nombre "${clean}" agregado para detectar tus vales.`);
  };

  const handleRemoveOwnerAlias = (aliasToRemove: string) => {
    const nextAliases = effectiveOwnerAliases.filter((a) => a !== aliasToRemove);
    updateSettings({ personalOwnerAliases: nextAliases });
  };

  const handleDismissVale = (valeKey: string) => {
    const existing = settings.dismissedPersonalValeKeys || [];
    if (existing.includes(valeKey)) return;
    updateSettings({ dismissedPersonalValeKeys: [...existing, valeKey] });
    showBanner('info', 'Vale marcado como ya conciliado / omitido.');
  };

  const handleRestoreVale = (valeKey: string) => {
    const existing = settings.dismissedPersonalValeKeys || [];
    updateSettings({
      dismissedPersonalValeKeys: existing.filter((k) => k !== valeKey),
    });
    showBanner('info', 'Vale restaurado a la lista activa.');
  };

  const handleCreditValeToPersonal = (vale: DerivedBusinessVale) => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal para acreditar este vale.');
      openNewPersonalAccountModal();
      return;
    }
    const chosenAccId =
      valeTargetAccountId && personalAccounts.some((a) => a.id === valeTargetAccountId)
        ? valeTargetAccountId
        : personalAccounts[0].id;

    const res = syncBusinessValeToPersonalAccount({
      personalAccountId: chosenAccId,
      valeExpenseId: vale.expenseId,
      valeMovementId: vale.movementId,
      date: vale.date,
      amountUSD: vale.amountUSD,
      amountBs: vale.amountBs,
      bcvRate: vale.bcvRate,
      description: vale.description,
      sourceAccountId: vale.sourceAccountId,
      sourceAccountName: vale.sourceAccountName,
      reference: vale.reference,
      notes: vale.notes,
    });

    if (!res) {
      showBanner('error', 'No se pudo acreditar el vale en tu cuenta personal.');
      return;
    }
    if (res.alreadySynced) {
      showBanner('info', 'Este vale ya estaba acreditado en tu cuenta personal.');
      return;
    }
    showBanner(
      'success',
      `Vale de ${formatUSD(res.movement.amountUSD)} acreditado en ${res.account.name}.`
    );
  };

  // --- Derived Owner Debts ---
  const ownerDebts = useMemo(() => {
    return treasuryDebts.filter(
      (d) => Boolean(d.isPersonalOwnerLoan) || Boolean(d.linkedPersonalAccountId)
    );
  }, [treasuryDebts]);

  const activeOwnerDebts = useMemo(
    () => ownerDebts.filter((d) => d.status !== 'PAGADA' && d.remainingAmountUSD > 0.009),
    [ownerDebts]
  );

  const ownerDebtStats = useMemo(() => {
    const pendingUSD =
      Math.round(
        activeOwnerDebts.reduce((s, d) => s + (Number(d.remainingAmountUSD) || 0), 0) * 100
      ) / 100;
    const paidUSD =
      Math.round(
        ownerDebts.reduce((s, d) => s + (Number(d.paidAmountUSD) || 0), 0) * 100
      ) / 100;
    const settledCount = ownerDebts.filter(
      (d) => d.status === 'PAGADA' || d.remainingAmountUSD <= 0.009
    ).length;
    return {
      pendingUSD,
      pendingBs: pendingUSD * bcvRate,
      paidUSD,
      settledCount,
    };
  }, [activeOwnerDebts, ownerDebts, bcvRate]);

  const pendingPayrollCommitments = useMemo(
    () =>
      treasuryCommitments.filter(
        (c) => !c.isPaid && c.category === 'NOMINA_SUELDOS'
      ),
    [treasuryCommitments]
  );

  const eligibleValeCommitments = useMemo(
    () =>
      treasuryCommitments.filter(
        (c) => !c.isPaid && c.category !== 'PROVEEDORES'
      ),
    [treasuryCommitments]
  );

  const allPendingCommitments = useMemo(
    () => treasuryCommitments.filter((c) => !c.isPaid),
    [treasuryCommitments]
  );

  // --- Owner Scheduled Payrolls & Team Payroll Quick Edit ---
  const [payrollScheduleScope, setPayrollScheduleScope] = useState<'OWNER' | 'ALL'>('OWNER');
  const [showPaidPayrollSchedules, setShowPaidPayrollSchedules] = useState(false);
  const [confirmDeleteCommitmentId, setConfirmDeleteCommitmentId] = useState<string | null>(null);

  const scheduledPayrollCommitments = useMemo(() => {
    const normAliases = effectiveOwnerAliases.map(normalizeMatchText).filter(Boolean);
    const ownerKeywords = ['dueno', 'propietario', 'mio', 'gerente', 'socio'];

    const isOwnerCommitment = (c: TreasuryCommitment) => {
      const haystack = normalizeMatchText(
        [c.workerName, c.title, c.notes].filter(Boolean).join(' ')
      );
      return (
        normAliases.some((alias) => haystack.includes(alias)) ||
        ownerKeywords.some((kw) => haystack.includes(kw))
      );
    };

    const allPayrolls = treasuryCommitments.filter((c) => {
      if (c.category !== 'NOMINA_SUELDOS') return false;
      if (payrollScheduleScope === 'OWNER' && !isOwnerCommitment(c)) return false;
      return true;
    });

    const pendingSorted = allPayrolls
      .filter((c) => !c.isPaid)
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

    const seenGroups = new Set<string>();
    const collapsedPending: TreasuryCommitment[] = [];
    for (const c of pendingSorted) {
      if (c.recurrenceGroupId) {
        if (seenGroups.has(c.recurrenceGroupId)) continue;
        seenGroups.add(c.recurrenceGroupId);
      }
      collapsedPending.push(c);
    }

    if (!showPaidPayrollSchedules) return collapsedPending;

    const paidSorted = allPayrolls
      .filter((c) => c.isPaid)
      .sort((a, b) => (b.paidAt || b.dueDate || '').localeCompare(a.paidAt || a.dueDate || ''))
      .slice(0, 12);

    return [...collapsedPending, ...paidSorted];
  }, [treasuryCommitments, effectiveOwnerAliases, payrollScheduleScope, showPaidPayrollSchedules]);

  // --- UI Filters ---
  const [showSettledDebts, setShowSettledDebts] = useState(false);
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [confirmDeleteMovId, setConfirmDeleteMovId] = useState<string | null>(null);
  const [movAccountFilter, setMovAccountFilter] = useState<string>('ALL');
  const [movKindFilter, setMovKindFilter] = useState<string>('ALL');
  const [movSearch, setMovSearch] = useState<string>('');

  // --- Modal 1: Create / Edit Personal Account ---
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<TreasuryAccount | null>(null);
  const [accName, setAccName] = useState('');
  const [accOwnerName, setAccOwnerName] = useState('');
  const [accGroup, setAccGroup] = useState<TreasuryAccountGroup>('EFECTIVO');
  const [accCurrency, setAccCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [accNativeBalance, setAccNativeBalance] = useState('0');
  const [accInstitution, setAccInstitution] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [accNotes, setAccNotes] = useState('');
  const [accError, setAccError] = useState('');

  // --- Modal 2: Receive / Edit Owner Payroll into Personal Account ---
  const [isPayrollModalOpen, setIsPayrollModalOpen] = useState(false);
  const [editingPayrollMovement, setEditingPayrollMovement] = useState<TreasuryMovement | null>(null);
  const [payrollSourceId, setPayrollSourceId] = useState('');
  const [payrollTargetId, setPayrollTargetId] = useState('');
  const [payrollCommitmentId, setPayrollCommitmentId] = useState('');
  const [payrollCurrency, setPayrollCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [payrollAmount, setPayrollAmount] = useState('');
  const [payrollRate, setPayrollRate] = useState(String(bcvRate));
  const [payrollDate, setPayrollDate] = useState(todayStr);
  const [payrollDescription, setPayrollDescription] = useState('Pago de Nómina / Sueldo Dueño');
  const [payrollReference, setPayrollReference] = useState('');
  const [payrollNotes, setPayrollNotes] = useState('');
  const [payrollSyncExpense, setPayrollSyncExpense] = useState(true);
  const [payrollError, setPayrollError] = useState('');

  // --- Modal 3: Pay Business Bill from Personal Account (Auto-creates Debt) ---
  const [isBizPayModalOpen, setIsBizPayModalOpen] = useState(false);
  const [bizPayPersonalAccId, setBizPayPersonalAccId] = useState('');
  const [bizPayCommitmentId, setBizPayCommitmentId] = useState('');
  const [bizPayCurrency, setBizPayCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [bizPayAmount, setBizPayAmount] = useState('');
  const [bizPayRate, setBizPayRate] = useState(String(bcvRate));
  const [bizPayDate, setBizPayDate] = useState(todayStr);
  const [bizPayConcept, setBizPayConcept] = useState('');
  const [bizPayPayee, setBizPayPayee] = useState('');
  const [bizPayExpenseCategory, setBizPayExpenseCategory] = useState(
    expenseCategories[0] || 'Otros Gastos'
  );
  const [bizPayTargetDebtId, setBizPayTargetDebtId] = useState('');
  const [bizPayPriority, setBizPayPriority] = useState<DebtPriority>('ALTA');
  const [bizPayDueDate, setBizPayDueDate] = useState('');
  const [bizPayReference, setBizPayReference] = useState('');
  const [bizPayNotes, setBizPayNotes] = useState('');
  const [bizPaySyncExpense, setBizPaySyncExpense] = useState(true);
  const [bizPayError, setBizPayError] = useState('');

  // --- Modal 4: Settle / Pay Owner Debt back from Business Treasury ---
  const [settleDebt, setSettleDebt] = useState<TreasuryDebt | null>(null);
  const [settleSourceAccId, setSettleSourceAccId] = useState('');
  const [settleCurrency, setSettleCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleRate, setSettleRate] = useState(String(bcvRate));
  const [settleDate, setSettleDate] = useState(todayStr);
  const [settleReference, setSettleReference] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [settleSyncExpense, setSettleSyncExpense] = useState(false);
  const [settleError, setSettleError] = useState('');

  // --- Modal 5: Direct Personal Finance Movement (External Income / Personal Expense) ---
  const [isDirectModalOpen, setIsDirectModalOpen] = useState(false);
  const [editingDirectMovement, setEditingDirectMovement] = useState<TreasuryMovement | null>(null);
  const [pendingDirectAfterAccount, setPendingDirectAfterAccount] = useState<'INGRESO' | 'GASTO' | null>(null);
  const [directType, setDirectType] = useState<'INGRESO' | 'GASTO'>('GASTO');
  const [directAccId, setDirectAccId] = useState('');
  const [directCurrency, setDirectCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [directAmount, setDirectAmount] = useState('');
  const [directRate, setDirectRate] = useState(String(bcvRate));
  const [directDate, setDirectDate] = useState(todayStr);
  const [directCategory, setDirectCategory] = useState(DEFAULT_PERSONAL_EXPENSE_CATEGORIES[0]);
  const [directIncomeSource, setDirectIncomeSource] = useState('');
  const [directCounterpartyName, setDirectCounterpartyName] = useState('');
  const [directDescription, setDirectDescription] = useState('');
  const [directReference, setDirectReference] = useState('');
  const [directNotes, setDirectNotes] = useState('');
  const [directError, setDirectError] = useState('');
  const [showInlineDirectCat, setShowInlineDirectCat] = useState(false);
  const [inlineDirectCatInput, setInlineDirectCatInput] = useState('');

  // --- Modal 6: Record Business Vale directly into Personal Account ---
  const [isValeModalOpen, setIsValeModalOpen] = useState(false);
  const [valeSourceAccId, setValeSourceAccId] = useState('');
  const [valeTargetPersonalAccId, setValeTargetPersonalAccId] = useState('');
  const [valeCommitmentId, setValeCommitmentId] = useState('');
  const [valeCurrency, setValeCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [valeAmount, setValeAmount] = useState('');
  const [valeRate, setValeRate] = useState(String(bcvRate));
  const [valeDate, setValeDate] = useState(todayStr);
  const [valeBeneficiary, setValeBeneficiary] = useState('');
  const [valeDescription, setValeDescription] = useState('');
  const [valeReference, setValeReference] = useState('');
  const [valeNotes, setValeNotes] = useState('');
  const [valeError, setValeError] = useState('');

  // --- Modal 7: Create / Edit Scheduled Owner or Team Payroll Commitment ---
  const [isOwnerSalaryModalOpen, setIsOwnerSalaryModalOpen] = useState(false);
  const [editingOwnerCommitment, setEditingOwnerCommitment] =
    useState<TreasuryCommitment | null>(null);
  const [ownerCmtTitle, setOwnerCmtTitle] = useState('Sueldo Semanal Propietario');
  const [ownerCmtWorkerName, setOwnerCmtWorkerName] = useState('');
  const [ownerCmtAmountUSD, setOwnerCmtAmountUSD] = useState('');
  const [ownerCmtDueDate, setOwnerCmtDueDate] = useState(todayStr);
  const [ownerCmtCurrency, setOwnerCmtCurrency] =
    useState<TreasuryCommitmentPaymentCurrency>('EFECTIVO_USD');
  const [ownerCmtRateType, setOwnerCmtRateType] =
    useState<TreasuryCommitmentRateType>('BCV');
  const [ownerCmtAppliedRate, setOwnerCmtAppliedRate] = useState(bcvRate.toFixed(2));
  const [ownerCmtRecurrence, setOwnerCmtRecurrence] =
    useState<TreasuryCommitmentRecurrence>('SEMANAL');
  const [ownerCmtRecurrenceMode, setOwnerCmtRecurrenceMode] =
    useState<TreasuryCommitmentRecurrenceMode>('PROGRESIVO');
  const [ownerCmtRecurrenceActive, setOwnerCmtRecurrenceActive] = useState(true);
  const [ownerCmtPropagateSeries, setOwnerCmtPropagateSeries] = useState(true);
  const [ownerCmtNotes, setOwnerCmtNotes] = useState('');
  const [ownerCmtError, setOwnerCmtError] = useState('');

  // --- Open Modal Helpers ---
  const resetAndOpenAccountModal = (pendingDirect?: 'INGRESO' | 'GASTO') => {
    setPendingDirectAfterAccount(pendingDirect ?? null);
    setEditingAccount(null);
    setAccName('');
    setAccOwnerName(effectiveOwnerAliases[0] || 'Dueño');
    setAccGroup('EFECTIVO');
    setAccCurrency('USD');
    setAccNativeBalance('0');
    setAccInstitution('');
    setAccNumber('');
    setAccNotes('');
    setAccError('');
    setIsAccountModalOpen(true);
  };

  const openNewPersonalAccountModal = () => {
    resetAndOpenAccountModal();
  };

  const openEditPersonalAccountModal = (acc: TreasuryAccount) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccOwnerName(acc.ownerName || 'Dueño');
    setAccGroup(acc.group);
    setAccCurrency(acc.currency);
    setAccNativeBalance(String(acc.nativeBalance ?? 0));
    setAccInstitution(acc.institution || '');
    setAccNumber(acc.accountNumber || '');
    setAccNotes(acc.notes || '');
    setAccError('');
    setIsAccountModalOpen(true);
  };

  const openPayrollModal = (presetPersonalAccId?: string, presetCommitment?: TreasuryCommitment) => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal para recibir tu sueldo o nómina.');
      openNewPersonalAccountModal();
      return;
    }
    if (treasuryAccounts.length === 0) {
      showBanner('error', 'No hay cuentas en Tesorería del negocio para descontar el pago.');
      return;
    }
    const preferredCurrency =
      presetCommitment?.paymentCurrency === 'BS' ? 'BS' : undefined;
    const defaultSource =
      (preferredCurrency
        ? treasuryAccounts.find((a) => a.currency === preferredCurrency)
        : undefined) || treasuryAccounts[0];
    const defaultTarget =
      personalAccounts.find((a) => a.id === presetPersonalAccId) || personalAccounts[0];
    const effectiveRate =
      presetCommitment?.appliedExchangeRate && presetCommitment.appliedExchangeRate > 0
        ? presetCommitment.appliedExchangeRate
        : bcvRate;
    const prefillAmount = presetCommitment
      ? defaultSource.currency === 'BS'
        ? String(Math.round(presetCommitment.amountUSD * effectiveRate * 100) / 100)
        : String(presetCommitment.amountUSD)
      : '';

    setEditingPayrollMovement(null);
    setPayrollSourceId(defaultSource.id);
    setPayrollTargetId(defaultTarget.id);
    setPayrollCommitmentId(presetCommitment?.id || '');
    setPayrollCurrency(defaultSource.currency);
    setPayrollAmount(prefillAmount);
    setPayrollRate(String(effectiveRate));
    setPayrollDate(todayStr);
    setPayrollDescription(presetCommitment?.title || 'Pago de Nómina / Sueldo Dueño');
    setPayrollReference('');
    setPayrollNotes('');
    setPayrollSyncExpense(true);
    setPayrollError('');
    setIsPayrollModalOpen(true);
  };

  const openEditPayrollModal = (mv: TreasuryMovement) => {
    const linkedBizMov = mv.linkedMovementId
      ? treasuryMovements.find((m) => m.id === mv.linkedMovementId)
      : undefined;
    const srcId =
      linkedBizMov?.accountId || mv.counterpartyAccountId || treasuryAccounts[0]?.id || '';
    const srcAcc = treasuryAccounts.find((a) => a.id === srcId);
    const dstAcc = personalAccounts.find((a) => a.id === mv.accountId);
    const cur: 'USD' | 'BS' | 'USDT' = srcAcc?.currency || dstAcc?.currency || 'USD';
    const rate = mv.bcvRate || bcvRate || 1;
    const amountInCur =
      cur === 'BS'
        ? Number(mv.amountBs) || Math.round((Number(mv.amountUSD) || 0) * rate * 100) / 100
        : Number(mv.amountUSD) || 0;

    setEditingPayrollMovement(mv);
    setPayrollSourceId(srcId);
    setPayrollTargetId(mv.accountId);
    setPayrollCommitmentId(mv.commitmentId || '');
    setPayrollCurrency(cur);
    setPayrollAmount(String(amountInCur));
    setPayrollRate(String(rate));
    setPayrollDate(mv.date || todayStr);
    setPayrollDescription(mv.description || 'Pago de Nómina / Sueldo Dueño');
    setPayrollReference(mv.reference || '');
    setPayrollNotes(mv.notes || '');
    setPayrollSyncExpense(Boolean(mv.expenseId));
    setPayrollError('');
    setIsPayrollModalOpen(true);
  };

  const openNewOwnerSalaryModal = () => {
    setEditingOwnerCommitment(null);
    setOwnerCmtTitle('Sueldo Semanal Propietario');
    setOwnerCmtWorkerName(effectiveOwnerAliases[0] || 'Propietario');
    setOwnerCmtAmountUSD('');
    setOwnerCmtDueDate(todayStr);
    setOwnerCmtCurrency('EFECTIVO_USD');
    setOwnerCmtRateType('BCV');
    setOwnerCmtAppliedRate(bcvRate.toFixed(2));
    setOwnerCmtRecurrence('SEMANAL');
    setOwnerCmtRecurrenceMode('PROGRESIVO');
    setOwnerCmtRecurrenceActive(true);
    setOwnerCmtPropagateSeries(true);
    setOwnerCmtNotes('');
    setOwnerCmtError('');
    setIsOwnerSalaryModalOpen(true);
  };

  const openEditOwnerSalaryModal = (cm: TreasuryCommitment) => {
    const currency: TreasuryCommitmentPaymentCurrency = cm.paymentCurrency || 'EFECTIVO_USD';
    const rateType: TreasuryCommitmentRateType = cm.exchangeRateType || 'BCV';
    const initialRate =
      cm.appliedExchangeRate && cm.appliedExchangeRate > 0 ? cm.appliedExchangeRate : bcvRate;
    const existingFreq: TreasuryCommitmentRecurrence =
      cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');

    setEditingOwnerCommitment(cm);
    setOwnerCmtTitle(cm.title);
    setOwnerCmtWorkerName(cm.workerName || effectiveOwnerAliases[0] || '');
    setOwnerCmtAmountUSD(String(cm.amountUSD));
    setOwnerCmtDueDate(cm.dueDate || todayStr);
    setOwnerCmtCurrency(currency);
    setOwnerCmtRateType(rateType);
    setOwnerCmtAppliedRate(initialRate.toFixed(2));
    setOwnerCmtRecurrence(existingFreq);
    setOwnerCmtRecurrenceMode(cm.recurrenceMode || 'PROGRESIVO');
    setOwnerCmtRecurrenceActive(cm.recurrenceActive !== false);
    setOwnerCmtPropagateSeries(true);
    setOwnerCmtNotes(cm.notes || '');
    setOwnerCmtError('');
    setIsOwnerSalaryModalOpen(true);
  };

  const openBizPayModal = (presetPersonalAccId?: string) => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal para registrar pagos cubiertos por ti.');
      openNewPersonalAccountModal();
      return;
    }
    const defaultAcc =
      personalAccounts.find((a) => a.id === presetPersonalAccId) || personalAccounts[0];
    setBizPayPersonalAccId(defaultAcc.id);
    setBizPayCommitmentId('');
    setBizPayCurrency(defaultAcc.currency);
    setBizPayAmount('');
    setBizPayRate(String(bcvRate));
    setBizPayDate(todayStr);
    setBizPayConcept('');
    setBizPayPayee('');
    setBizPayExpenseCategory(expenseCategories[0] || 'Otros Gastos');
    setBizPayTargetDebtId('');
    setBizPayPriority('ALTA');
    setBizPayDueDate('');
    setBizPayReference('');
    setBizPayNotes('');
    setBizPaySyncExpense(true);
    setBizPayError('');
    setIsBizPayModalOpen(true);
  };

  const openSettleDebtModal = (debt: TreasuryDebt) => {
    if (treasuryAccounts.length === 0) {
      showBanner('error', 'No hay cuentas en Tesorería del negocio para saldar la deuda.');
      return;
    }
    const preferredBiz =
      treasuryAccounts.find((a) => a.currency === 'USD') || treasuryAccounts[0];
    const rate = bcvRate;
    setSettleDebt(debt);
    setSettleSourceAccId(preferredBiz.id);
    setSettleCurrency(preferredBiz.currency);
    setSettleRate(String(rate));
    setSettleAmount(
      preferredBiz.currency === 'BS'
        ? String(Math.round(debt.remainingAmountUSD * rate * 100) / 100)
        : String(debt.remainingAmountUSD)
    );
    setSettleDate(todayStr);
    setSettleReference('');
    setSettleNotes('');
    setSettleSyncExpense(false);
    setSettleError('');
  };

  const openDirectModalWithAccount = (type: 'INGRESO' | 'GASTO', targetAcc: TreasuryAccount) => {
    setEditingDirectMovement(null);
    setDirectType(type);
    setDirectAccId(targetAcc.id);
    setDirectCurrency(targetAcc.currency);
    setDirectAmount('');
    setDirectRate(String(bcvRate));
    setDirectDate(todayStr);
    setDirectCategory(
      type === 'INGRESO'
        ? personalIncomeCategories[0] || 'Otros Ingresos Externos'
        : personalExpenseCategories[0] || 'Alimentación / Mercado'
    );
    setDirectIncomeSource('');
    setDirectCounterpartyName('');
    setDirectDescription('');
    setDirectReference('');
    setDirectNotes('');
    setDirectError('');
    setShowInlineDirectCat(false);
    setInlineDirectCatInput('');
    setIsDirectModalOpen(true);
  };

  const openDirectModal = (type: 'INGRESO' | 'GASTO', presetAccId?: string) => {
    if (personalAccounts.length === 0) {
      showBanner(
        'info',
        type === 'INGRESO'
          ? 'Primero crea tu Cuenta Personal para registrar ingresos externos.'
          : 'Crea primero una Cuenta Personal.'
      );
      resetAndOpenAccountModal(type);
      return;
    }
    const acc =
      personalAccounts.find((a) => a.id === presetAccId) || personalAccounts[0];
    openDirectModalWithAccount(type, acc);
  };

  const openEditDirectMovementModal = (mv: TreasuryMovement) => {
    const acc = personalAccounts.find((a) => a.id === mv.accountId);
    const rate = mv.bcvRate || bcvRate || 1;
    const movCurrency = acc?.currency || 'USD';
    const amountInCurrency =
      movCurrency === 'BS'
        ? Number(mv.amountBs) || Math.round((Number(mv.amountUSD) || 0) * rate * 100) / 100
        : Number(mv.amountUSD) || 0;

    setEditingDirectMovement(mv);
    setDirectType(mv.type === 'INGRESO' ? 'INGRESO' : 'GASTO');
    setDirectAccId(mv.accountId);
    setDirectCurrency(movCurrency);
    setDirectAmount(String(amountInCurrency));
    setDirectRate(String(rate));
    setDirectDate(mv.date || todayStr);
    setDirectCategory(
      mv.category ||
        (mv.type === 'INGRESO'
          ? personalIncomeCategories[0]
          : personalExpenseCategories[0])
    );
    setDirectIncomeSource(mv.incomeSource || '');
    setDirectCounterpartyName(mv.counterpartyAccountName || '');
    setDirectDescription(mv.description || '');
    setDirectReference(mv.reference || '');
    setDirectNotes(mv.notes || '');
    setDirectError('');
    setShowInlineDirectCat(false);
    setInlineDirectCatInput('');
    setIsDirectModalOpen(true);
  };

  const openNewValeModal = () => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal para recibir el vale.');
      openNewPersonalAccountModal();
      return;
    }
    if (treasuryAccounts.length === 0) {
      showBanner('error', 'No hay cuentas en Tesorería del negocio para descontar el vale.');
      return;
    }
    const defaultSrc = treasuryAccounts[0];
    const defaultDst =
      (valeTargetAccountId && personalAccounts.find((a) => a.id === valeTargetAccountId)) ||
      personalAccounts[0];
    const defaultBeneficiary = effectiveOwnerAliases[0] || defaultDst.ownerName || 'Dueño';

    setValeSourceAccId(defaultSrc.id);
    setValeTargetPersonalAccId(defaultDst.id);
    setValeCommitmentId('');
    setValeCurrency(defaultSrc.currency);
    setValeAmount('');
    setValeRate(String(bcvRate));
    setValeDate(todayStr);
    setValeBeneficiary(defaultBeneficiary);
    setValeDescription(`Vale / Adelanto - ${defaultBeneficiary}`);
    setValeReference('');
    setValeNotes('');
    setValeError('');
    setIsValeModalOpen(true);
  };

  // --- Inline Custom Category Handler ---
  const handleAddInlineDirectCategory = () => {
    const clean = inlineDirectCatInput.trim();
    if (!clean) return;
    if (directType === 'INGRESO') {
      const exists = personalIncomeCategories.some(
        (c) => c.toLowerCase() === clean.toLowerCase()
      );
      if (!exists) {
        updateSettings({
          personalIncomeCategories: [...(settings.personalIncomeCategories || []), clean],
        });
      }
      setDirectCategory(clean);
    } else {
      const exists = personalExpenseCategories.some(
        (c) => c.toLowerCase() === clean.toLowerCase()
      );
      if (!exists) {
        updateSettings({
          personalExpenseCategories: [...(settings.personalExpenseCategories || []), clean],
        });
      }
      setDirectCategory(clean);
    }
    setInlineDirectCatInput('');
    setShowInlineDirectCat(false);
  };

  // --- Submit Handlers ---
  const handleSavePersonalAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      setAccError(
        'Escribe un nombre para tu cuenta personal (Ej: Caja Personal $, Banesco Personal).'
      );
      return;
    }
    const parsedBal = parseFloat(accNativeBalance);
    if (Number.isNaN(parsedBal)) {
      setAccError('Ingresa un saldo válido (puede ser 0).');
      return;
    }

    if (editingAccount) {
      updateTreasuryAccount(editingAccount.id, {
        name: accName.trim(),
        ownerName: accOwnerName.trim() || undefined,
        group: accGroup,
        currency: accCurrency,
        nativeBalance: parsedBal,
        institution: accInstitution.trim() || undefined,
        accountNumber: accNumber.trim() || undefined,
        notes: accNotes.trim() || undefined,
        isPersonalAccount: true,
      });
      setIsAccountModalOpen(false);
      setPendingDirectAfterAccount(null);
      showBanner('success', `Cuenta personal "${accName.trim()}" actualizada.`);
    } else {
      const createdAccount = addTreasuryAccount({
        name: accName.trim(),
        ownerName: accOwnerName.trim() || 'Dueño',
        group: accGroup,
        currency: accCurrency,
        nativeBalance: parsedBal,
        institution: accInstitution.trim() || undefined,
        accountNumber: accNumber.trim() || undefined,
        notes: accNotes.trim() || undefined,
        isPersonalAccount: true,
      });
      setIsAccountModalOpen(false);
      const pendingAction = pendingDirectAfterAccount;
      setPendingDirectAfterAccount(null);
      showBanner(
        'success',
        `Cuenta personal "${accName.trim()}" creada. No suma en la Tesorería del negocio.`
      );
      if (pendingAction && createdAccount) {
        openDirectModalWithAccount(pendingAction, createdAccount);
      }
    }
  };

  const handleConfirmPayroll = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payrollAmount);
    const rate = parseFloat(payrollRate) || bcvRate;
    if (!payrollSourceId || !payrollTargetId) {
      setPayrollError('Selecciona la cuenta del negocio y la cuenta personal destino.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setPayrollError('Ingresa un monto válido mayor a 0.');
      return;
    }

    if (editingPayrollMovement) {
      const res = updatePersonalPayrollPayment(editingPayrollMovement.id, {
        date: payrollDate || todayStr,
        sourceAccountId: payrollSourceId,
        targetPersonalAccountId: payrollTargetId,
        amountInput: amt,
        inputCurrency: payrollCurrency,
        bcvRate: rate,
        description: payrollDescription.trim() || undefined,
        reference: payrollReference.trim() || undefined,
        notes: payrollNotes.trim() || undefined,
        syncToExpense: payrollSyncExpense,
      });
      if (!res) {
        setPayrollError('No se pudo actualizar el pago de sueldo. Revisa los datos.');
        return;
      }
      setIsPayrollModalOpen(false);
      setEditingPayrollMovement(null);
      showBanner(
        'success',
        `Sueldo actualizado (${formatUSD(res.personalMovement.amountUSD)}) en ${res.personalAccount.name}.`
      );
      return;
    }

    const res = recordPersonalPayrollPayment({
      date: payrollDate || todayStr,
      sourceAccountId: payrollSourceId,
      targetPersonalAccountId: payrollTargetId,
      commitmentId: payrollCommitmentId || undefined,
      amountInput: amt,
      inputCurrency: payrollCurrency,
      bcvRate: rate,
      description: payrollDescription.trim() || undefined,
      reference: payrollReference.trim() || undefined,
      notes: payrollNotes.trim() || undefined,
      syncToExpense: payrollSyncExpense,
    });
    if (!res) {
      setPayrollError('No se pudo registrar el pago de nómina. Revisa los datos.');
      return;
    }
    setIsPayrollModalOpen(false);
    showBanner(
      'success',
      `Sueldo de ${formatUSD(res.personalMovement.amountUSD)} transferido desde ${res.sourceAccount.name} a tu cuenta personal ${res.personalAccount.name}.`
    );
  };

  const handleSaveOwnerSalaryCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerCmtTitle.trim()) {
      setOwnerCmtError('Escribe un concepto para este sueldo o nómina.');
      return;
    }
    const amtUSD = parseFloat(ownerCmtAmountUSD);
    if (Number.isNaN(amtUSD) || amtUSD <= 0) {
      setOwnerCmtError('Ingresa un monto válido en USD mayor a 0.');
      return;
    }

    let finalRateType: TreasuryCommitmentRateType | undefined;
    let finalAppliedRate: number | undefined;
    if (ownerCmtCurrency === 'BS') {
      const parsedRate = parseFloat(ownerCmtAppliedRate);
      if (Number.isNaN(parsedRate) || parsedRate <= 0) {
        setOwnerCmtError('Ingresa una tasa en Bs válida mayor a 0.');
        return;
      }
      finalRateType = ownerCmtRateType;
      finalAppliedRate = Math.round(parsedRate * 100) / 100;
    }

    const isRecurring = ownerCmtRecurrence !== 'UNICO';
    const dayOfWeek =
      ownerCmtRecurrence === 'SEMANAL'
        ? new Date(`${ownerCmtDueDate || todayStr}T12:00:00`).getDay()
        : undefined;
    const cleanWorkerName = ownerCmtWorkerName.trim() || effectiveOwnerAliases[0] || 'Propietario';

    const duplicate = findDuplicateTreasuryCommitment(
      {
        title: ownerCmtTitle.trim(),
        workerName: cleanWorkerName,
        category: 'NOMINA_SUELDOS',
        dueDate: ownerCmtDueDate || todayStr,
        recurrenceFrequency: ownerCmtRecurrence,
        isRecurringMonthly: ownerCmtRecurrence === 'MENSUAL',
      },
      editingOwnerCommitment?.id
    );
    if (duplicate) {
      setOwnerCmtError(
        `Ya existe un sueldo pendiente equivalente: "${duplicate.title}"${
          duplicate.workerName ? ` (${duplicate.workerName})` : ''
        } · Vence: ${duplicate.dueDate} · ${formatUSD(duplicate.amountUSD)}. Edita el existente en lugar de duplicarlo.`
      );
      return;
    }

    if (editingOwnerCommitment) {
      const propagate =
        Boolean(editingOwnerCommitment.recurrenceGroupId) &&
        isRecurring &&
        ownerCmtRecurrenceActive &&
        ownerCmtPropagateSeries;
      updateTreasuryCommitment(
        editingOwnerCommitment.id,
        {
          title: ownerCmtTitle.trim(),
          workerName: cleanWorkerName,
          category: 'NOMINA_SUELDOS',
          dueDate: ownerCmtDueDate || todayStr,
          amountUSD: Math.round(amtUSD * 100) / 100,
          paymentCurrency: ownerCmtCurrency,
          exchangeRateType: finalRateType,
          appliedExchangeRate: finalAppliedRate,
          isRecurringMonthly: ownerCmtRecurrence === 'MENSUAL',
          recurrenceFrequency: ownerCmtRecurrence,
          recurrenceMode: isRecurring ? ownerCmtRecurrenceMode : undefined,
          recurrenceDayOfWeek: dayOfWeek,
          recurrenceActive: isRecurring ? ownerCmtRecurrenceActive : false,
          notes: ownerCmtNotes.trim() || undefined,
        },
        { propagateToFuturePending: propagate }
      );
      setIsOwnerSalaryModalOpen(false);
      setEditingOwnerCommitment(null);
      showBanner(
        'success',
        `Sueldo "${ownerCmtTitle.trim()}" actualizado${
          propagate ? ' (incluyendo próximos pagos pendientes de la serie).' : '.'
        }`
      );
      return;
    }

    addTreasuryCommitment({
      title: ownerCmtTitle.trim(),
      workerName: cleanWorkerName,
      category: 'NOMINA_SUELDOS',
      dueDate: ownerCmtDueDate || todayStr,
      amountUSD: Math.round(amtUSD * 100) / 100,
      bcvRate: finalAppliedRate || bcvRate,
      paymentCurrency: ownerCmtCurrency,
      exchangeRateType: finalRateType,
      appliedExchangeRate: finalAppliedRate,
      isRecurringMonthly: ownerCmtRecurrence === 'MENSUAL',
      recurrenceFrequency: ownerCmtRecurrence,
      recurrenceMode: isRecurring ? ownerCmtRecurrenceMode : undefined,
      recurrenceDayOfWeek: dayOfWeek,
      recurrenceActive: isRecurring ? ownerCmtRecurrenceActive : false,
      notes: ownerCmtNotes.trim() || undefined,
    });
    setIsOwnerSalaryModalOpen(false);
    showBanner(
      'success',
      `Sueldo "${ownerCmtTitle.trim()}" programado por ${formatUSD(amtUSD)}.`
    );
  };

  const handleConfirmBizPaymentFromPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(bizPayAmount);
    const rate = parseFloat(bizPayRate) || bcvRate;
    if (!bizPayPersonalAccId) {
      setBizPayError('Selecciona tu cuenta personal de donde sale el dinero.');
      return;
    }
    if (!bizPayConcept.trim()) {
      setBizPayError('Describe qué cuenta o gasto del negocio pagaste.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setBizPayError('Ingresa un monto válido mayor a 0.');
      return;
    }
    const res = recordBusinessPaymentFromPersonalAccount({
      date: bizPayDate || todayStr,
      personalAccountId: bizPayPersonalAccId,
      amountInput: amt,
      inputCurrency: bizPayCurrency,
      bcvRate: rate,
      concept: bizPayConcept.trim(),
      payee: bizPayPayee.trim() || undefined,
      expenseCategory: bizPayExpenseCategory,
      commitmentId: bizPayCommitmentId || undefined,
      targetDebtId: bizPayTargetDebtId || undefined,
      debtPriority: bizPayPriority,
      debtDueDate: bizPayDueDate || undefined,
      reference: bizPayReference.trim() || undefined,
      notes: bizPayNotes.trim() || undefined,
      syncToExpense: bizPaySyncExpense,
    });
    if (!res) {
      setBizPayError('No se pudo registrar el pago. Verifica los datos.');
      return;
    }
    setIsBizPayModalOpen(false);
    showBanner(
      'success',
      `Pagado ${formatUSD(res.personalMovement.amountUSD)} desde ${res.personalAccount.name}. Deuda ${res.debt.debtNumber} registrada a tu favor (${formatUSD(res.debt.remainingAmountUSD)} pendiente).`
    );
  };

  const handleConfirmSettleDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleDebt) return;
    const amt = parseFloat(settleAmount);
    const rate = parseFloat(settleRate) || bcvRate;
    if (!settleSourceAccId) {
      setSettleError('Selecciona la cuenta de Tesorería del negocio que pagará la deuda.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setSettleError('Ingresa un monto válido mayor a 0.');
      return;
    }
    const res = recordDebtPayment(settleDebt.id, {
      date: settleDate || todayStr,
      amountInput: amt,
      inputCurrency: settleCurrency,
      bcvRate: rate,
      accountId: settleSourceAccId,
      reference: settleReference.trim() || undefined,
      notes: settleNotes.trim() || undefined,
      syncToExpense: settleSyncExpense,
    });
    if (!res) {
      setSettleError('No se pudo procesar el abono. Verifica los datos.');
      return;
    }
    setSettleDebt(null);
    const personalCreditMsg = res.personalCreditAccount
      ? ` y acreditado automáticamente en ${res.personalCreditAccount.name}`
      : '';
    const statusMsg =
      res.debt.status === 'PAGADA'
        ? ' ¡Deuda saldada al 100%!'
        : ` Saldo pendiente: ${formatUSD(res.debt.remainingAmountUSD)}.`;
    showBanner(
      'success',
      `Pago de ${formatUSD(res.payment.amountUSD)} descontado de ${res.account.name}${personalCreditMsg}.${statusMsg}`
    );
  };

  const handleConfirmDirectMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(directAmount);
    const rate = parseFloat(directRate) || bcvRate;
    if (!directAccId) {
      setDirectError('Selecciona una cuenta personal.');
      return;
    }
    if (directType === 'INGRESO' && !directIncomeSource.trim()) {
      setDirectError(
        'Indica la fuente externa de este ingreso (Ej: Otro negocio, Alquiler, Trabajo independiente).'
      );
      return;
    }
    if (!directDescription.trim()) {
      setDirectError('Escribe una descripción para el movimiento.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setDirectError('Ingresa un monto válido mayor a 0.');
      return;
    }

    const cleanCategory =
      directCategory.trim() ||
      (directType === 'INGRESO' ? 'Otros Ingresos Externos' : 'Otros Gastos Personales');

    if (editingDirectMovement) {
      const res = updateTreasuryMovement(editingDirectMovement.id, {
        date: directDate || todayStr,
        type: directType,
        accountId: directAccId,
        category: cleanCategory,
        description: directDescription.trim(),
        amountInput: amt,
        inputCurrency: directCurrency,
        bcvRate: rate,
        reference: directReference.trim() || undefined,
        notes: directNotes.trim() || undefined,
        incomeSource:
          directType === 'INGRESO'
            ? directIncomeSource.trim() || cleanCategory
            : undefined,
        counterpartyAccountName:
          directType === 'GASTO' ? directCounterpartyName.trim() || undefined : undefined,
      });
      if (!res) {
        setDirectError('No se pudo actualizar el movimiento.');
        return;
      }
      setIsDirectModalOpen(false);
      setEditingDirectMovement(null);
      showBanner(
        'success',
        `Movimiento actualizado en ${res.account.name} (${formatUSD(res.movement.amountUSD)}).`
      );
      return;
    }

    const res = recordPersonalDirectMovement({
      date: directDate || todayStr,
      accountId: directAccId,
      type: directType,
      category: cleanCategory,
      description: directDescription.trim(),
      amountInput: amt,
      inputCurrency: directCurrency,
      bcvRate: rate,
      incomeSource:
        directType === 'INGRESO'
          ? directIncomeSource.trim() || cleanCategory
          : undefined,
      counterpartyName:
        directType === 'GASTO' ? directCounterpartyName.trim() || undefined : undefined,
      reference: directReference.trim() || undefined,
      notes: directNotes.trim() || undefined,
    });
    if (!res) {
      setDirectError('No se pudo registrar el movimiento.');
      return;
    }
    setIsDirectModalOpen(false);
    showBanner(
      'success',
      directType === 'INGRESO'
        ? `Ingreso externo de ${formatUSD(res.movement.amountUSD)} (${res.movement.incomeSource || cleanCategory}) acreditado en ${res.account.name} sin afectar la Tesorería del negocio.`
        : `Gasto personal de ${formatUSD(res.movement.amountUSD)} registrado en ${res.account.name}.`
    );
  };

  const handleConfirmNewVale = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(valeAmount);
    const rate = parseFloat(valeRate) || bcvRate;
    if (!valeSourceAccId || !valeTargetPersonalAccId) {
      setValeError('Selecciona la cuenta del negocio de donde sale y tu cuenta personal destino.');
      return;
    }
    if (!valeBeneficiary.trim()) {
      setValeError('Indica a nombre de quién se registra el vale.');
      return;
    }
    if (!valeDescription.trim()) {
      setValeError('Escribe un concepto para el vale.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setValeError('Ingresa un monto válido mayor a 0.');
      return;
    }

    const res = recordValeFromBusinessToPersonalAccount({
      date: valeDate || todayStr,
      sourceAccountId: valeSourceAccId,
      targetPersonalAccountId: valeTargetPersonalAccId,
      commitmentId: valeCommitmentId || undefined,
      amountInput: amt,
      inputCurrency: valeCurrency,
      bcvRate: rate,
      beneficiary: valeBeneficiary.trim(),
      description: valeDescription.trim(),
      reference: valeReference.trim() || undefined,
      notes: valeNotes.trim() || undefined,
    });
    if (!res) {
      setValeError('No se pudo registrar el vale. Verifica las cuentas y el monto.');
      return;
    }
    setIsValeModalOpen(false);
    showBanner(
      'success',
      `Vale de ${formatUSD(res.personalMovement.amountUSD)} descontado de ${res.sourceAccount.name} y acreditado en ${res.personalAccount.name}.`
    );
  };

  // --- Filtered lists ---
  const visibleOwnerDebts = useMemo(() => {
    return ownerDebts.filter((d) =>
      showSettledDebts ? true : d.status !== 'PAGADA' && d.remainingAmountUSD > 0.009
    );
  }, [ownerDebts, showSettledDebts]);

  const filteredMovements = useMemo(() => {
    const q = movSearch.trim().toLowerCase();
    return personalMovements.filter((mv) => {
      if (movAccountFilter !== 'ALL' && mv.accountId !== movAccountFilter) return false;
      if (movKindFilter !== 'ALL' && mv.personalMovementKind !== movKindFilter) return false;
      if (!q) return true;
      return (
        (mv.description || '').toLowerCase().includes(q) ||
        (mv.accountName || '').toLowerCase().includes(q) ||
        (mv.category || '').toLowerCase().includes(q) ||
        (mv.incomeSource || '').toLowerCase().includes(q) ||
        (mv.movementNumber || '').toLowerCase().includes(q) ||
        (mv.counterpartyAccountName || '').toLowerCase().includes(q)
      );
    });
  }, [personalMovements, movAccountFilter, movKindFilter, movSearch]);

  // --- Live previews ---
  const payrollPreview = useMemo(() => {
    const raw = parseFloat(payrollAmount) || 0;
    const rate = parseFloat(payrollRate) || bcvRate;
    const usd =
      payrollCurrency === 'BS'
        ? Math.round((raw / rate) * 100) / 100
        : Math.round(raw * 100) / 100;
    const bs =
      payrollCurrency === 'BS'
        ? Math.round(raw * 100) / 100
        : Math.round(usd * rate * 100) / 100;
    const src = treasuryAccounts.find((a) => a.id === payrollSourceId);
    const dst = personalAccounts.find((a) => a.id === payrollTargetId);
    return { usd, bs, src, dst };
  }, [
    payrollAmount,
    payrollRate,
    payrollCurrency,
    bcvRate,
    treasuryAccounts,
    personalAccounts,
    payrollSourceId,
    payrollTargetId,
  ]);

  const bizPayPreview = useMemo(() => {
    const raw = parseFloat(bizPayAmount) || 0;
    const rate = parseFloat(bizPayRate) || bcvRate;
    const usd =
      bizPayCurrency === 'BS'
        ? Math.round((raw / rate) * 100) / 100
        : Math.round(raw * 100) / 100;
    const bs =
      bizPayCurrency === 'BS'
        ? Math.round(raw * 100) / 100
        : Math.round(usd * rate * 100) / 100;
    const acc = personalAccounts.find((a) => a.id === bizPayPersonalAccId);
    const afterUSD = acc
      ? Math.round(
          ((acc.currency === 'BS' ? acc.nativeBalance / bcvRate : acc.nativeBalance) - usd) * 100
        ) / 100
      : 0;
    return { usd, bs, acc, afterUSD };
  }, [bizPayAmount, bizPayRate, bizPayCurrency, bcvRate, personalAccounts, bizPayPersonalAccId]);

  const settlePreview = useMemo(() => {
    if (!settleDebt) return null;
    const raw = parseFloat(settleAmount) || 0;
    const rate = parseFloat(settleRate) || bcvRate;
    const usd =
      settleCurrency === 'BS'
        ? Math.round((raw / rate) * 100) / 100
        : Math.round(raw * 100) / 100;
    const bs =
      settleCurrency === 'BS'
        ? Math.round(raw * 100) / 100
        : Math.round(usd * rate * 100) / 100;
    const srcAcc = treasuryAccounts.find((a) => a.id === settleSourceAccId);
    const dstPersonal = settleDebt.linkedPersonalAccountId
      ? personalAccounts.find((a) => a.id === settleDebt.linkedPersonalAccountId)
      : undefined;
    const afterDebt = Math.round(Math.max(0, settleDebt.remainingAmountUSD - usd) * 100) / 100;
    return { usd, bs, srcAcc, dstPersonal, afterDebt };
  }, [
    settleDebt,
    settleAmount,
    settleRate,
    settleCurrency,
    bcvRate,
    treasuryAccounts,
    personalAccounts,
    settleSourceAccId,
  ]);

  const directPreview = useMemo(() => {
    const raw = parseFloat(directAmount) || 0;
    const rate = parseFloat(directRate) || bcvRate;
    const usd =
      directCurrency === 'BS'
        ? Math.round((raw / rate) * 100) / 100
        : Math.round(raw * 100) / 100;
    const bs =
      directCurrency === 'BS'
        ? Math.round(raw * 100) / 100
        : Math.round(usd * rate * 100) / 100;
    return { usd, bs };
  }, [directAmount, directRate, directCurrency, bcvRate]);

  const valePreview = useMemo(() => {
    const raw = parseFloat(valeAmount) || 0;
    const rate = parseFloat(valeRate) || bcvRate;
    const usd =
      valeCurrency === 'BS'
        ? Math.round((raw / rate) * 100) / 100
        : Math.round(raw * 100) / 100;
    const bs =
      valeCurrency === 'BS'
        ? Math.round(raw * 100) / 100
        : Math.round(usd * rate * 100) / 100;
    const src = treasuryAccounts.find((a) => a.id === valeSourceAccId);
    const dst = personalAccounts.find((a) => a.id === valeTargetPersonalAccId);
    return { usd, bs, src, dst };
  }, [
    valeAmount,
    valeRate,
    valeCurrency,
    bcvRate,
    treasuryAccounts,
    personalAccounts,
    valeSourceAccId,
    valeTargetPersonalAccId,
  ]);

  const activeCategoriesForDirect = useMemo(() => {
    if (directType === 'GASTO') return personalExpenseCategories;
    return personalIncomeCategories.filter(
      (cat) => cat.toLowerCase() !== 'sueldo / negocio' || cat === directCategory
    );
  }, [directType, personalIncomeCategories, personalExpenseCategories, directCategory]);

  return (
    <div className="space-y-6">
      {/* Header + Action Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cuenta y Finanzas Personales del Dueño
              </h2>
              <p className="text-xs text-slate-500">
                Excluida de la Tesorería y reportes del negocio · Controla tus ingresos (sueldo, vales y externos), gastos personales y deudas del negocio hacia ti
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewPersonalAccountModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            Nueva Cuenta
          </button>
          <button
            type="button"
            onClick={() => openDirectModal('INGRESO')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Registrar ingreso personal proveniente de fuentes externas al negocio"
          >
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            + Ingreso Externo
          </button>
          <button
            type="button"
            onClick={() => openDirectModal('GASTO')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
            - Gasto Personal
          </button>
          <button
            type="button"
            onClick={() => openPayrollModal()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
            Cobrar Mi Sueldo
          </button>
          <button
            type="button"
            onClick={() => openBizPayModal()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <HandCoins className="w-3.5 h-3.5 text-amber-400" />
            Pagar Cuenta del Negocio
          </button>
        </div>
      </div>

      {/* 3-Column Account & Debt KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Saldo en Cuentas Personales
            </span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {formatUSD(personalAccountsTotalUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(personalAccountsTotalBs)}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {personalAccounts.length}{' '}
              {personalAccounts.length === 1 ? 'cuenta personal' : 'cuentas personales'}
            </span>
            <span className="font-semibold text-slate-700">Fuera de Tesorería</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Deuda del Negocio Hacia Mí
            </span>
            <HandCoins className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                ownerDebtStats.pendingUSD > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {formatUSD(ownerDebtStats.pendingUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(ownerDebtStats.pendingBs)}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Por cobrar al negocio</span>
            <span className="font-semibold text-slate-700 font-mono tabular-nums">
              {activeOwnerDebts.length}{' '}
              {activeOwnerDebts.length === 1 ? 'deuda activa' : 'deudas activas'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Reembolsado a Tu Favor
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
              {formatUSD(ownerDebtStats.paidUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(ownerDebtStats.paidUSD * bcvRate)}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Deudas liquidadas</span>
            <span className="font-semibold text-emerald-700 font-mono tabular-nums">
              {ownerDebtStats.settledCount} de {ownerDebts.length}
            </span>
          </div>
        </div>
      </div>

      {/* Control de Finanzas Personales (Ingresos del Negocio + Otros Ingresos vs Gastos Personales) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <PieChart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Control de Finanzas Personales
              </h3>
              <p className="text-xs text-slate-500">
                Balance de tus ingresos del negocio (sueldo y vales), ingresos externos y gastos personales reales (excluye préstamos al negocio)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'THIS_MONTH', label: 'Este Mes' },
                { id: 'PREV_MONTH', label: 'Mes Anterior' },
                { id: 'LAST_30_DAYS', label: 'Últimos 30 días' },
                { id: 'ALL', label: 'Todo' },
              ] as { id: FinancePeriodFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFinancePeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  financePeriod === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowBreakdown((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              {showBreakdown ? 'Ocultar desglose' : 'Ver desglose'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Ingresos del Negocio
            </span>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {formatUSD(personalFinanceStats.businessIncomeUSD)}
            </p>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              Sueldos: {formatUSD(personalFinanceStats.payrollUSD)} ({personalFinanceStats.payrollCount}) · Vales:{' '}
              {formatUSD(personalFinanceStats.valesUSD)} ({personalFinanceStats.valesCount})
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                Ingresos Externos (Fuera del Negocio)
              </span>
              <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums">
                +{formatUSD(personalFinanceStats.externalIncomeUSD)}
              </p>
              <p className="text-[11px] text-emerald-700/80">
                {personalFinanceStats.externalIncomeCount}{' '}
                {personalFinanceStats.externalIncomeCount === 1
                  ? 'ingreso externo registrado'
                  : 'ingresos externos registrados'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openDirectModal('INGRESO')}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              Agregar Ingreso Externo
            </button>
          </div>

          <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">
              Gastos Personales
            </span>
            <p className="text-xl font-bold text-rose-700 font-mono tabular-nums">
              -{formatUSD(personalFinanceStats.personalExpenseUSD)}
            </p>
            <p className="text-[11px] text-rose-700/80">
              {personalFinanceStats.personalExpenseCount}{' '}
              {personalFinanceStats.personalExpenseCount === 1 ? 'gasto registrado' : 'gastos registrados'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Flujo Neto Personal
            </span>
            <p
              className={`text-xl font-bold font-mono tabular-nums ${
                personalFinanceStats.netFlowUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {personalFinanceStats.netFlowUSD >= 0 ? '+' : ''}
              {formatUSD(personalFinanceStats.netFlowUSD)}
            </p>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              Total ingresos: {formatUSD(personalFinanceStats.totalPersonalIncomeUSD)}
            </p>
          </div>
        </div>

        {(personalFinanceStats.bizLoanUSD > 0 || personalFinanceStats.bizReimbursementUSD > 0) && (
          <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/60 border border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              <strong>Movimientos de capital con el negocio (fuera de tus gastos personales):</strong>
            </span>
            <span className="font-mono tabular-nums">
              Cubierto al negocio: <strong>{formatUSD(personalFinanceStats.bizLoanUSD)}</strong> · Reembolsado:{' '}
              <strong>{formatUSD(personalFinanceStats.bizReimbursementUSD)}</strong>
            </span>
          </div>
        )}

        {showBreakdown &&
          (personalFinanceStats.incomeBreakdown.length > 0 ||
            personalFinanceStats.expenseBreakdown.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Ingresos por Origen / Categoría
                  </h4>
                  <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                    {formatUSD(personalFinanceStats.totalPersonalIncomeUSD)}
                  </span>
                </div>
                {personalFinanceStats.incomeBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">Sin ingresos en este período.</p>
                ) : (
                  <div className="space-y-2">
                    {personalFinanceStats.incomeBreakdown.map((item) => {
                      const pct =
                        personalFinanceStats.totalPersonalIncomeUSD > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (item.usd / personalFinanceStats.totalPersonalIncomeUSD) * 100
                              )
                            )
                          : 0;
                      return (
                        <div key={item.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-800 truncate pr-2">
                              {item.label}{' '}
                              <span className="text-[10px] text-slate-400">({item.count})</span>
                            </span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                              {formatUSD(item.usd)}{' '}
                              <span className="text-[10px] text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-emerald-600"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Gastos Personales por Categoría
                  </h4>
                  <span className="text-xs font-mono font-bold text-rose-700 tabular-nums">
                    {formatUSD(personalFinanceStats.personalExpenseUSD)}
                  </span>
                </div>
                {personalFinanceStats.expenseBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    Sin gastos personales en este período.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {personalFinanceStats.expenseBreakdown.map((item) => {
                      const pct =
                        personalFinanceStats.personalExpenseUSD > 0
                          ? Math.min(
                              100,
                              Math.round((item.usd / personalFinanceStats.personalExpenseUSD) * 100)
                            )
                          : 0;
                      return (
                        <div key={item.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-800 truncate pr-2">
                              {item.label}{' '}
                              <span className="text-[10px] text-slate-400">({item.count})</span>
                            </span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                              {formatUSD(item.usd)}{' '}
                              <span className="text-[10px] text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-rose-600"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
      </section>

      {/* Section: Scheduled Owner Salary & Team Payrolls */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Mi Sueldo Programado y Nóminas ({scheduledPayrollCommitments.filter((c) => !c.isPaid).length} pendientes)
              </h3>
              <p className="text-xs text-slate-500">
                Programa, edita o cobra tu sueldo como propietario y consulta o ajusta los sueldos fijos del equipo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setPayrollScheduleScope('OWNER')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  payrollScheduleScope === 'OWNER'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Solo mi sueldo
              </button>
              <button
                type="button"
                onClick={() => setPayrollScheduleScope('ALL')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  payrollScheduleScope === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas las nóminas
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPaidPayrollSchedules((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer whitespace-nowrap"
            >
              {showPaidPayrollSchedules ? 'Ocultar pagadas' : 'Ver pagadas'}
            </button>

            <button
              type="button"
              onClick={openNewOwnerSalaryModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              Programar Mi Sueldo
            </button>
          </div>
        </div>

        {scheduledPayrollCommitments.length === 0 ? (
          <div className="p-7 text-center text-xs text-slate-500 space-y-1.5">
            <p>
              {payrollScheduleScope === 'OWNER'
                ? 'No tienes un sueldo de propietario programado en Nómina.'
                : 'No hay sueldos ni nóminas pendientes registradas.'}
            </p>
            <p className="text-[11px] text-slate-400">
              Usa &quot;Programar Mi Sueldo&quot; para fijar tu sueldo semanal/quincenal/mensual o cambia a &quot;Todas las nóminas&quot; para editar las del equipo.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scheduledPayrollCommitments.map((cm) => {
              const freq = cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
              const freqLabel =
                freq === 'SEMANAL'
                  ? 'Semanal'
                  : freq === 'QUINCENAL'
                    ? 'Quincenal'
                    : freq === 'MENSUAL'
                      ? 'Mensual'
                      : 'Único';
              const isOverdue = !cm.isPaid && cm.dueDate < todayStr;
              const effectiveRate =
                cm.appliedExchangeRate && cm.appliedExchangeRate > 0
                  ? cm.appliedExchangeRate
                  : cm.bcvRate || bcvRate;
              const equivBs =
                cm.paymentCurrency === 'BS'
                  ? Math.round(cm.amountUSD * effectiveRate * 100) / 100
                  : Math.round(cm.amountUSD * bcvRate * 100) / 100;

              return (
                <div
                  key={cm.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900">{cm.title}</span>
                      {cm.workerName && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700">{cm.workerName}</span>
                        </>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                        <Repeat className="w-3 h-3 text-slate-400" />
                        {freqLabel}
                      </span>
                      <span className="text-slate-300">·</span>
                      {cm.isPaid ? (
                        <span className="font-semibold text-emerald-700">Pagado</span>
                      ) : isOverdue ? (
                        <span className="font-semibold text-rose-700">Vencido ({cm.dueDate})</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Clock className="w-3 h-3" />
                          Vence {cm.dueDate}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Moneda:{' '}
                        <strong className="text-slate-700">
                          {cm.paymentCurrency === 'BS'
                            ? `Bolívares (${cm.exchangeRateType || 'BCV'} ${effectiveRate.toFixed(2)})`
                            : 'Efectivo USD ($)'}
                        </strong>
                      </span>
                      {(cm.advancesTotalUSD || 0) > 0 && (
                        <span>
                          · Vales descontados:{' '}
                          <strong className="text-amber-700 font-mono tabular-nums">
                            -{formatUSD(cm.advancesTotalUSD || 0)}
                          </strong>
                        </span>
                      )}
                      {cm.notes && <span>· {cm.notes}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                        {formatUSD(cm.amountUSD)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatBs(equivBs)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!cm.isPaid && (
                        <button
                          type="button"
                          onClick={() => openPayrollModal(undefined, cm)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                          title="Cobrar este sueldo en tu cuenta personal"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Cobrar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditOwnerSalaryModal(cm)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        title="Editar sueldo o serie recurrente"
                      >
                        <Pencil className="w-3 h-3" />
                        Editar
                      </button>
                      {confirmDeleteCommitmentId === cm.id ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteTreasuryCommitment(cm.id);
                              setConfirmDeleteCommitmentId(null);
                              showBanner('info', `Sueldo "${cm.title}" eliminado.`);
                            }}
                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCommitmentId(null)}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCommitmentId(cm.id)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Eliminar sueldo programado"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section: Connected Business Vales ("Vales de Tesorería a Mi Nombre") */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Vales de Tesorería a Mi Nombre ({pendingOwnerValesCount} pendientes por acreditar)
                </h3>
                <p className="text-xs text-slate-500">
                  Detecta automáticamente los vales y adelantos registrados en Tesorería o Gastos del negocio a tu nombre para acreditarlos en tu cuenta personal
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setValesViewScope('MINE')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    valesViewScope === 'MINE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  A mi nombre ({ownerValesCount})
                </button>
                <button
                  type="button"
                  onClick={() => setValesViewScope('ALL')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    valesViewScope === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos los vales ({businessVales.filter((v) => !v.isDismissed).length})
                </button>
              </div>

              {dismissedValesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDismissedVales((prev) => !prev)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  {showDismissedVales
                    ? 'Ocultar conciliados'
                    : `Conciliados (${dismissedValesCount})`}
                </button>
              )}

              <button
                type="button"
                onClick={openNewValeModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                Nuevo Vale desde Tesorería
              </button>
            </div>
          </div>

          {/* Owner Aliases & Default Target Personal Account Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                Nombres / Alias para detectar tus vales:
              </span>
              {effectiveOwnerAliases.map((alias) => (
                <span
                  key={alias}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-800"
                >
                  {alias}
                  {effectiveOwnerAliases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOwnerAlias(alias)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      title={`Quitar alias "${alias}"`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              <form onSubmit={handleAddOwnerAlias} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newAliasInput}
                  onChange={(e) => setNewAliasInput(e.target.value)}
                  placeholder="Agregar tu nombre/alias..."
                  className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] w-40"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  + Añadir
                </button>
              </form>
            </div>

            {personalAccounts.length > 1 && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-slate-500">
                  Acreditar en:
                </span>
                <select
                  value={valeTargetAccountId || personalAccounts[0]?.id || ''}
                  onChange={(e) => setValeTargetAccountId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {personalAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {visibleBusinessVales.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-1">
            <p>
              {valesViewScope === 'MINE'
                ? 'No hay vales del negocio registrados con tus nombres/alias configurados.'
                : 'No hay vales ni adelantos de sueldo registrados en el negocio.'}
            </p>
            {valesViewScope === 'MINE' && businessVales.length > 0 && (
              <p className="text-[11px] text-slate-400">
                Si un vale tiene otro nombre o descripción, agrega ese nombre arriba o cambia a &quot;Todos los vales&quot;.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleBusinessVales.map((vale) => {
              const synced = vale.syncedPersonalMovement;
              return (
                <div
                  key={vale.valeKey}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-slate-500">{vale.date}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-bold text-slate-900">{vale.description}</span>
                      {vale.beneficiary && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700">
                            Para: {vale.beneficiary}
                          </span>
                        </>
                      )}
                      <span className="text-slate-300">·</span>
                      {synced ? (
                        <span className="font-semibold text-emerald-700">
                          Acreditado en {synced.accountName}
                        </span>
                      ) : vale.isDismissed ? (
                        <span className="font-semibold text-slate-500">Ya conciliado</span>
                      ) : (
                        <span className="font-semibold text-amber-700">
                          Pendiente por acreditar
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      {vale.sourceAccountName && (
                        <span>
                          Salió de: <strong className="text-slate-700">{vale.sourceAccountName}</strong>
                        </span>
                      )}
                      {vale.commitmentTitle && (
                        <span>
                          · Descontado de: <strong className="text-slate-700">{vale.commitmentTitle}</strong>
                        </span>
                      )}
                      {vale.reference && <span>· Ref: {vale.reference}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                        {formatUSD(vale.amountUSD)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatBs(vale.amountBs)}
                      </p>
                    </div>

                    {synced ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Sincronizado
                      </span>
                    ) : vale.isDismissed ? (
                      <button
                        type="button"
                        onClick={() => handleRestoreVale(vale.valeKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restaurar
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCreditValeToPersonal(vale)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Acreditar en Mi Cuenta
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissVale(vale.valeKey)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 cursor-pointer whitespace-nowrap"
                          title="Marcar como ya recibido o no aplica a mi cuenta"
                        >
                          <EyeOff className="w-3 h-3" />
                          Ignorar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 1: Personal Accounts List */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tus Cuentas Personales</h3>
            <p className="text-xs text-slate-500">
              Cuentas separadas para recibir tu nómina, vales, otros ingresos y controlar tus gastos sin alterar el saldo operativo de la tienda
            </p>
          </div>
        </div>

        {personalAccounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              Aún no has creado ninguna cuenta personal
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crea tu cuenta personal (en Dólares, Bolívares o USDT) para recibir pagos de tu sueldo, acreditar vales, registrar ingresos externos y cubrir cuentas del negocio dejando deuda a tu favor.
            </p>
            <button
              type="button"
              onClick={openNewPersonalAccountModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              Crear Mi Primera Cuenta Personal
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {personalAccounts.map((acc) => {
              const liveUSD =
                acc.currency === 'BS'
                  ? Math.round(((Number(acc.nativeBalance) || 0) / bcvRate) * 100) / 100
                  : Math.round((Number(acc.nativeBalance) || 0) * 100) / 100;
              return (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {acc.group === 'EFECTIVO' ? (
                          <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : acc.group === 'BANCO_NACIONAL' ? (
                          <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                        ) : (
                          <Coins className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                        <h4 className="text-sm font-bold text-slate-900 truncate">{acc.name}</h4>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {GROUP_LABELS[acc.group]} · {acc.currency}
                        {acc.ownerName ? ` · ${acc.ownerName}` : ''}
                        {acc.institution ? ` · ${acc.institution}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditPersonalAccountModal(acc)}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 cursor-pointer"
                        title="Editar cuenta personal"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteAccountId === acc.id ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              deleteTreasuryAccount(acc.id);
                              setConfirmDeleteAccountId(null);
                              showBanner('info', `Cuenta personal "${acc.name}" eliminada.`);
                            }}
                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAccountId(null)}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] font-semibold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccountId(acc.id)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Eliminar cuenta personal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                      {formatNativeBalance(acc)}
                    </p>
                    {acc.currency !== 'USD' && (
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        ≈ {formatUSD(liveUSD)}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => openDirectModal('INGRESO', acc.id)}
                      className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                      title="Agregar ingreso externo a esta cuenta"
                    >
                      + Ingreso Externo
                    </button>
                    <button
                      type="button"
                      onClick={() => openDirectModal('GASTO', acc.id)}
                      className="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-900 cursor-pointer whitespace-nowrap"
                    >
                      - Gasto
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayrollModal(acc.id)}
                      className="px-2 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      Cobrar Sueldo
                    </button>
                    <button
                      type="button"
                      onClick={() => openBizPayModal(acc.id)}
                      className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      Pagar Negocio
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Business Debts Owed to Owner */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Deudas del Negocio Hacia Mí ({activeOwnerDebts.length} pendientes)
            </h3>
            <p className="text-xs text-slate-500">
              Cada pago que haces para el negocio desde tu cuenta personal queda registrado aquí y en Deudas de Tesorería. Al saldarlo, el dinero vuelve automáticamente a tu cuenta personal.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettledDebts((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              {showSettledDebts
                ? 'Ocultar saldadas'
                : `Ver saldadas (${ownerDebtStats.settledCount})`}
            </button>
            <button
              type="button"
              onClick={() => openBizPayModal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              Nuevo Pago al Negocio
            </button>
          </div>
        </div>

        {visibleOwnerDebts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {ownerDebts.length === 0
              ? 'No tienes deudas registradas por pagos realizados desde tu cuenta personal.'
              : 'Todas tus deudas registradas con el negocio ya están saldadas al 100%.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleOwnerDebts.map((debt) => {
              const isPaid = debt.status === 'PAGADA' || debt.remainingAmountUSD <= 0.009;
              const pct =
                debt.totalAmountUSD > 0
                  ? Math.min(100, Math.round((debt.paidAmountUSD / debt.totalAmountUSD) * 100))
                  : 0;
              return (
                <div
                  key={debt.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-500">
                        {debt.debtNumber}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-bold text-slate-900">{debt.title}</span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-semibold ${
                          isPaid ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {isPaid ? 'Saldada' : 'Pendiente por cobrar'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Cuenta acreedora:{' '}
                        <strong className="text-slate-700">
                          {debt.linkedPersonalAccountName || debt.creditor}
                        </strong>
                      </span>
                      <span>·</span>
                      <span className="font-mono">{debt.startDate}</span>
                      {debt.notes && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-md">{debt.notes}</span>
                        </>
                      )}
                    </div>

                    <div className="max-w-md space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          Cobrado:{' '}
                          <strong className="font-mono text-slate-800 tabular-nums">
                            {formatUSD(debt.paidAmountUSD)}
                          </strong>{' '}
                          de{' '}
                          <span className="font-mono tabular-nums">
                            {formatUSD(debt.totalAmountUSD)}
                          </span>
                        </span>
                        <span className="font-mono font-bold text-slate-700 tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            isPaid ? 'bg-emerald-600' : 'bg-amber-600'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                    <div className="text-left lg:text-right">
                      <p className="text-[11px] text-slate-500">
                        {isPaid ? 'Total liquidado' : 'Por cobrar'}
                      </p>
                      <p
                        className={`text-base font-bold font-mono tabular-nums ${
                          isPaid ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {formatUSD(isPaid ? debt.totalAmountUSD : debt.remainingAmountUSD)}
                      </p>
                      {!isPaid && (
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatBs(debt.remainingAmountUSD * bcvRate)}
                        </p>
                      )}
                    </div>

                    {!isPaid && (
                      <button
                        type="button"
                        onClick={() => openSettleDebtModal(debt)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Saldar / Abonar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Personal Movements Ledger */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Movimientos de Cuenta Personal ({filteredMovements.length})
              </h3>
              <p className="text-xs text-slate-500">
                Historial privado de sueldos recibidos, vales acreditados, ingresos externos, gastos personales, pagos al negocio y reembolsos
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openDirectModal('INGRESO')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Ingreso Externo
              </button>
              <button
                type="button"
                onClick={() => openDirectModal('GASTO')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
                Registrar Gasto
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={movSearch}
                onChange={(e) => setMovSearch(e.target.value)}
                placeholder="Buscar descripción, origen, categoría..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <select
              value={movAccountFilter}
              onChange={(e) => setMovAccountFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">Todas las cuentas personales</option>
              {personalAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
            <select
              value={movKindFilter}
              onChange={(e) => setMovKindFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">Todos los tipos de movimiento</option>
              <option value="INGRESO_PERSONAL">Ingresos externos (fuera del negocio)</option>
              <option value="NOMINA_RECIBIDA">Sueldo / Nómina cobrada</option>
              <option value="VALE_RECIBIDO">Vales recibidos del negocio</option>
              <option value="RETIRO_PERSONAL">Gastos / Retiros personales</option>
              <option value="PRESTAMO_A_NEGOCIO">Pago al negocio (Generó deuda)</option>
              <option value="COBRO_DEUDA_NEGOCIO">Reembolso de deuda cobrado</option>
            </select>
          </div>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No hay movimientos registrados en tus cuentas personales con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Cuenta Personal</th>
                  <th className="py-3 px-4">Tipo / Concepto</th>
                  <th className="py-3 px-4 text-right">Monto USD</th>
                  <th className="py-3 px-4 text-right">Equiv. Bs</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMovements.map((mv) => {
                  const isIncome = mv.type === 'INGRESO';
                  const canEditDirect =
                    mv.personalMovementKind === 'INGRESO_PERSONAL' ||
                    mv.personalMovementKind === 'RETIRO_PERSONAL';
                  const canEditPayroll = mv.personalMovementKind === 'NOMINA_RECIBIDA';
                  return (
                    <tr key={mv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        <div>{mv.date}</div>
                        <div className="text-[10px] text-slate-400">{mv.movementNumber}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{mv.accountName}</div>
                        {mv.incomeSource && (
                          <div className="text-[11px] text-emerald-700 font-medium">
                            {mv.personalMovementKind === 'INGRESO_PERSONAL'
                              ? 'Fuente externa: '
                              : 'Origen: '}
                            {mv.incomeSource}
                          </div>
                        )}
                        {mv.counterpartyAccountName && (
                          <div className="text-[11px] text-slate-500">
                            {isIncome ? 'Desde: ' : mv.personalMovementKind === 'RETIRO_PERSONAL' ? 'Comercio: ' : 'Hacia: '}
                            {mv.counterpartyAccountName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{mv.description}</div>
                        <div className="text-[11px] text-slate-500">
                          {mv.category ||
                            (mv.personalMovementKind
                              ? PERSONAL_KIND_LABEL[mv.personalMovementKind]
                              : '')}
                          {mv.personalMovementKind &&
                          mv.category &&
                          mv.category !== PERSONAL_KIND_LABEL[mv.personalMovementKind]
                            ? ` · ${PERSONAL_KIND_LABEL[mv.personalMovementKind]}`
                            : ''}
                          {mv.reference ? ` · Ref: ${mv.reference}` : ''}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                          isIncome ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatUSD(mv.amountUSD)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {formatBs(mv.amountBs)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {(canEditDirect || canEditPayroll) && (
                            <button
                              type="button"
                              onClick={() =>
                                canEditPayroll
                                  ? openEditPayrollModal(mv)
                                  : openEditDirectMovementModal(mv)
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                              title={
                                canEditPayroll
                                  ? 'Editar pago de mi sueldo'
                                  : 'Editar movimiento personal'
                              }
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {confirmDeleteMovId === mv.id ? (
                            <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                              <span className="text-[10px] font-semibold text-rose-700">
                                ¿Revertir?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTreasuryMovement(mv.id, true);
                                  setConfirmDeleteMovId(null);
                                  showBanner(
                                    'info',
                                    'Movimiento personal eliminado y saldo ajustado.'
                                  );
                                }}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Sí
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMovId(null)}
                                className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMovId(mv.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Eliminar movimiento y revertir saldo personal"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
      </section>

      {/* =================================================================== */}
      {/* MODAL 1: CREAR / EDITAR CUENTA PERSONAL                             */}
      {/* =================================================================== */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingAccount ? 'Editar Cuenta Personal' : 'Nueva Cuenta Personal'}
                </h3>
                <p className="text-xs text-slate-500">
                  Esta cuenta es privada y NO se suma a la liquidez del negocio
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAccountModalOpen(false);
                  setPendingDirectAfterAccount(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePersonalAccount} className="p-5 space-y-3.5">
              {accError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {accError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre de la Cuenta Personal *
                </label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ej: Mi Billetera USD, Banco Personal, Binance Personal"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Titular / Dueño
                  </label>
                  <input
                    type="text"
                    value={accOwnerName}
                    onChange={(e) => setAccOwnerName(e.target.value)}
                    placeholder="Dueño"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Cuenta
                  </label>
                  <select
                    value={accGroup}
                    onChange={(e) => setAccGroup(e.target.value as TreasuryAccountGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="BANCO_NACIONAL">Banco Nacional</option>
                    <option value="BILLETERA_DIVISAS">Billetera / Divisas</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={accCurrency}
                    onChange={(e) =>
                      setAccCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">Dólares (USD)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Saldo Actual ({accCurrency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={accNativeBalance}
                    onChange={(e) => setAccNativeBalance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Banco / Lugar (opcional)
                  </label>
                  <input
                    type="text"
                    value={accInstitution}
                    onChange={(e) => setAccInstitution(e.target.value)}
                    placeholder="Banesco, Efectivo..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Últimos dígitos (opcional)
                  </label>
                  <input
                    type="text"
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                    placeholder="Ej: 1234"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={accNotes}
                  onChange={(e) => setAccNotes(e.target.value)}
                  placeholder="Uso personal..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsAccountModalOpen(false);
                    setPendingDirectAfterAccount(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-amber-400" />
                  {editingAccount ? 'Guardar Cambios' : 'Crear Cuenta Personal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: COBRAR MI SUELDO / NÓMINA EN CUENTA PERSONAL               */}
      {/* =================================================================== */}
      {isPayrollModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingPayrollMovement
                    ? 'Editar Pago de Mi Sueldo'
                    : 'Cobrar Mi Sueldo / Nómina'}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingPayrollMovement
                    ? 'Actualiza el monto, cuentas o fecha y ajusta automáticamente Tesorería, Cuenta Personal y Gastos'
                    : 'Descuenta de Tesorería del negocio y deposita el pago en tu cuenta personal'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPayrollModalOpen(false);
                  setEditingPayrollMovement(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayroll} className="p-5 space-y-3.5">
              {payrollError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {payrollError}
                </div>
              )}

              {!editingPayrollMovement && pendingPayrollCommitments.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vincular a Sueldo Planificado en Nómina (opcional)
                  </label>
                  <select
                    value={payrollCommitmentId}
                    onChange={(e) => {
                      const cmId = e.target.value;
                      setPayrollCommitmentId(cmId);
                      const cm = pendingPayrollCommitments.find((c) => c.id === cmId);
                      if (cm) {
                        setPayrollDescription(cm.title);
                        if (payrollCurrency === 'BS') {
                          const rt =
                            cm.appliedExchangeRate && cm.appliedExchangeRate > 0
                              ? cm.appliedExchangeRate
                              : bcvRate;
                          setPayrollRate(String(rt));
                          setPayrollAmount(String(Math.round(cm.amountUSD * rt * 100) / 100));
                        } else {
                          setPayrollAmount(String(cm.amountUSD));
                        }
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">Pago directo de sueldo (sin compromiso vinculado)</option>
                    {pendingPayrollCommitments.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.title} · Pendiente: {formatUSD(cm.amountUSD)} (vence {cm.dueDate})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sale de Cuenta del Negocio *
                  </label>
                  <select
                    required
                    value={payrollSourceId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPayrollSourceId(id);
                      const acc = treasuryAccounts.find((a) => a.id === id);
                      if (acc) setPayrollCurrency(acc.currency);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {treasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {formatNativeBalance(acc)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Entra a Tu Cuenta Personal *
                  </label>
                  <select
                    required
                    value={payrollTargetId}
                    onChange={(e) => setPayrollTargetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {personalAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {formatNativeBalance(acc)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={payrollCurrency}
                    onChange={(e) =>
                      setPayrollCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monto ({payrollCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={payrollAmount}
                    onChange={(e) => setPayrollAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Bs/USD
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={payrollRate}
                    onChange={(e) => setPayrollRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Concepto / Descripción
                  </label>
                  <input
                    type="text"
                    value={payrollDescription}
                    onChange={(e) => setPayrollDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={payrollDate}
                    onChange={(e) => setPayrollDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia (opcional)
                  </label>
                  <input
                    type="text"
                    value={payrollReference}
                    onChange={(e) => setPayrollReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notas (opcional)
                  </label>
                  <input
                    type="text"
                    value={payrollNotes}
                    onChange={(e) => setPayrollNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payrollSyncExpense}
                  onChange={(e) => setPayrollSyncExpense(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                <span className="text-xs text-slate-700">
                  Registrar en <strong>Gastos del Negocio (Sueldos y Nómina)</strong> sin descontar doble
                </span>
              </label>

              {payrollPreview.usd > 0 && payrollPreview.src && payrollPreview.dst && (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Sale de {payrollPreview.src.name}:</span>
                    <span className="font-mono font-bold text-rose-700 tabular-nums">
                      -{formatUSD(payrollPreview.usd)} ({formatBs(payrollPreview.bs)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Entra a {payrollPreview.dst.name}:</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      +{formatUSD(payrollPreview.usd)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsPayrollModalOpen(false);
                    setEditingPayrollMovement(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {editingPayrollMovement ? 'Guardar Cambios' : 'Confirmar Pago de Sueldo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: PAGAR CUENTA DEL NEGOCIO DESDE CUENTA PERSONAL             */}
      {/* =================================================================== */}
      {isBizPayModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pagar Cuenta del Negocio con Tu Cuenta Personal
                </h3>
                <p className="text-xs text-slate-500">
                  Descuenta de tu cuenta personal y registra automáticamente una deuda del negocio hacia ti
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBizPayModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBizPaymentFromPersonal} className="p-5 space-y-3.5">
              {bizPayError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {bizPayError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ¿De qué Cuenta Personal sale el dinero? *
                </label>
                <select
                  required
                  value={bizPayPersonalAccId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setBizPayPersonalAccId(id);
                    const acc = personalAccounts.find((a) => a.id === id);
                    if (acc) setBizPayCurrency(acc.currency);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {personalAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} · Disponible: {formatNativeBalance(acc)}
                    </option>
                  ))}
                </select>
              </div>

              {allPendingCommitments.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ¿Cubre un Compromiso / Gasto Fijo pendiente? (opcional)
                  </label>
                  <select
                    value={bizPayCommitmentId}
                    onChange={(e) => {
                      const cmId = e.target.value;
                      setBizPayCommitmentId(cmId);
                      const cm = allPendingCommitments.find((c) => c.id === cmId);
                      if (cm) {
                        setBizPayConcept(cm.title);
                        if (bizPayCurrency === 'BS') {
                          const rt =
                            cm.appliedExchangeRate && cm.appliedExchangeRate > 0
                              ? cm.appliedExchangeRate
                              : bcvRate;
                          setBizPayRate(String(rt));
                          setBizPayAmount(String(Math.round(cm.amountUSD * rt * 100) / 100));
                        } else {
                          setBizPayAmount(String(cm.amountUSD));
                        }
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">No (gasto directo / proveedor / reposición)</option>
                    {allPendingCommitments.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.title} · {formatUSD(cm.amountUSD)} (vence {cm.dueDate})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Concepto del Pago del Negocio *
                  </label>
                  <input
                    type="text"
                    required
                    value={bizPayConcept}
                    onChange={(e) => setBizPayConcept(e.target.value)}
                    placeholder="Ej: Pago de alquiler, Repuestos urgentes, Luz"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    A quién se pagó (opcional)
                  </label>
                  <input
                    type="text"
                    value={bizPayPayee}
                    onChange={(e) => setBizPayPayee(e.target.value)}
                    placeholder="Proveedor, arrendador, servicio..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={bizPayCurrency}
                    onChange={(e) =>
                      setBizPayCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monto ({bizPayCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={bizPayAmount}
                    onChange={(e) => setBizPayAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Bs/USD
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={bizPayRate}
                    onChange={(e) => setBizPayRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Categoría de Gasto del Negocio
                  </label>
                  <select
                    value={bizPayExpenseCategory}
                    onChange={(e) => setBizPayExpenseCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {expenseCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha del Pago
                  </label>
                  <input
                    type="date"
                    value={bizPayDate}
                    onChange={(e) => setBizPayDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              {activeOwnerDebts.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ¿Cómo registrar la deuda hacia ti?
                  </label>
                  <select
                    value={bizPayTargetDebtId}
                    onChange={(e) => setBizPayTargetDebtId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">Crear una nueva deuda individual a mi favor</option>
                    {activeOwnerDebts.map((d) => (
                      <option key={d.id} value={d.id}>
                        Sumar a deuda existente: {d.debtNumber} · {d.title} (
                        {formatUSD(d.remainingAmountUSD)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!bizPayTargetDebtId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Prioridad de Cobro
                    </label>
                    <select
                      value={bizPayPriority}
                      onChange={(e) => setBizPayPriority(e.target.value as DebtPriority)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="ALTA">Alta</option>
                      <option value="MEDIA">Media</option>
                      <option value="BAJA">Baja</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fecha estimada cobro (opc.)
                    </label>
                    <input
                      type="date"
                      value={bizPayDueDate}
                      onChange={(e) => setBizPayDueDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia (opcional)
                  </label>
                  <input
                    type="text"
                    value={bizPayReference}
                    onChange={(e) => setBizPayReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notas (opcional)
                  </label>
                  <input
                    type="text"
                    value={bizPayNotes}
                    onChange={(e) => setBizPayNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bizPaySyncExpense}
                  onChange={(e) => setBizPaySyncExpense(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                <span className="text-xs text-slate-700">
                  Registrar también en <strong>Gastos del Negocio</strong> (sin descontar Tesorería del negocio)
                </span>
              </label>

              {bizPayPreview.usd > 0 && bizPayPreview.acc && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      Se descuenta de {bizPayPreview.acc.name}:
                    </span>
                    <span className="font-mono font-bold text-rose-700 tabular-nums">
                      -{formatUSD(bizPayPreview.usd)} ({formatBs(bizPayPreview.bs)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Deuda registrada a tu favor:</span>
                    <span className="font-mono font-bold text-amber-800 tabular-nums">
                      +{formatUSD(bizPayPreview.usd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Nuevo saldo personal estimado:</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        bizPayPreview.afterUSD < 0 ? 'text-rose-700' : 'text-slate-900'
                      }`}
                    >
                      {formatUSD(bizPayPreview.afterUSD)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsBizPayModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <HandCoins className="w-3.5 h-3.5 text-amber-400" />
                  Registrar Pago y Deuda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: SALDAR / ABONAR DEUDA DESDE TESORERÍA DEL NEGOCIO          */}
      {/* =================================================================== */}
      {settleDebt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  Saldar / Abonar Deuda Hacia Mí
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {settleDebt.debtNumber} · {settleDebt.title} · Pendiente:{' '}
                  {formatUSD(settleDebt.remainingAmountUSD)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleDebt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettleDebt} className="p-5 space-y-3.5">
              {settleError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {settleError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pagar desde Cuenta del Negocio (Tesorería) *
                </label>
                <select
                  required
                  value={settleSourceAccId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSettleSourceAccId(id);
                    const acc = treasuryAccounts.find((a) => a.id === id);
                    if (acc) {
                      setSettleCurrency(acc.currency);
                      const rt = parseFloat(settleRate) || bcvRate;
                      setSettleAmount(
                        acc.currency === 'BS'
                          ? String(Math.round(settleDebt.remainingAmountUSD * rt * 100) / 100)
                          : String(settleDebt.remainingAmountUSD)
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {treasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} · Disponible: {formatNativeBalance(acc)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={settleCurrency}
                    onChange={(e) =>
                      setSettleCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monto ({settleCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Bs/USD
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={settleRate}
                    onChange={(e) => setSettleRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia
                  </label>
                  <input
                    type="text"
                    value={settleReference}
                    onChange={(e) => setSettleReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nota
                  </label>
                  <input
                    type="text"
                    value={settleNotes}
                    onChange={(e) => setSettleNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settleSyncExpense}
                  onChange={(e) => setSettleSyncExpense(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                <span className="text-xs text-slate-700">
                  Registrar también en <strong>Gastos del Negocio</strong> (déjalo desmarcado si ya registraste el gasto original)
                </span>
              </label>

              {settlePreview && settlePreview.usd > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                  {settlePreview.srcAcc && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">
                        Sale de {settlePreview.srcAcc.name} (Negocio):
                      </span>
                      <span className="font-mono font-bold text-rose-700 tabular-nums">
                        -{formatUSD(settlePreview.usd)} ({formatBs(settlePreview.bs)})
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      Se acredita en{' '}
                      {settlePreview.dstPersonal?.name ||
                        settleDebt.linkedPersonalAccountName ||
                        'Tu Cuenta Personal'}
                      :
                    </span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      +{formatUSD(settlePreview.usd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-emerald-200/80">
                    <span className="text-slate-700 font-semibold">
                      Saldo pendiente de la deuda:
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatUSD(settlePreview.afterDebt)}
                      {settlePreview.afterDebt <= 0.009 ? ' (Liquidada 100%)' : ''}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSettleDebt(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirmar Reembolso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 5: INGRESO PERSONAL (ESPECIFICADO) O GASTO PERSONAL           */}
      {/* =================================================================== */}
      {isDirectModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingDirectMovement
                    ? directType === 'INGRESO'
                      ? 'Editar Ingreso Externo Personal'
                      : 'Editar Gasto Personal'
                    : directType === 'INGRESO'
                      ? 'Registrar Ingreso Externo (Fuera del Negocio)'
                      : 'Registrar Gasto Personal'}
                </h3>
                <p className="text-xs text-slate-500">
                  {directType === 'INGRESO'
                    ? 'Dinero proveniente de fuentes externas al negocio (otros negocios, alquileres, trabajos aparte, remesas). No altera la Tesorería ni ventas del negocio.'
                    : 'Control personal independiente (no afecta la Tesorería ni las métricas del negocio)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsDirectModalOpen(false);
                  setEditingDirectMovement(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDirectMovement} className="p-5 space-y-3.5">
              {directError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {directError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setDirectType('INGRESO');
                    if (!personalIncomeCategories.includes(directCategory)) {
                      setDirectCategory(
                        personalIncomeCategories[0] || 'Otros Ingresos Externos'
                      );
                    }
                  }}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    directType === 'INGRESO'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  + Ingreso Externo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectType('GASTO');
                    if (!personalExpenseCategories.includes(directCategory)) {
                      setDirectCategory(
                        personalExpenseCategories[0] || 'Alimentación / Mercado'
                      );
                    }
                  }}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    directType === 'GASTO'
                      ? 'bg-white text-rose-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  - Gasto Personal
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cuenta Personal *
                </label>
                <select
                  required
                  value={directAccId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDirectAccId(id);
                    const acc = personalAccounts.find((a) => a.id === id);
                    if (acc) setDirectCurrency(acc.currency);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {personalAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} · {formatNativeBalance(acc)}
                    </option>
                  ))}
                </select>
              </div>

              {directType === 'INGRESO' && (
                <div className="space-y-2 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80">
                  <div>
                    <span className="block text-[11px] font-semibold text-emerald-900 mb-1.5">
                      Selección rápida de fuente externa:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {EXTERNAL_INCOME_SOURCE_PRESETS.map((preset) => {
                        const isSelected =
                          directIncomeSource.trim().toLowerCase() ===
                          preset.label.toLowerCase();
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setDirectIncomeSource(preset.label);
                              setDirectCategory(preset.category);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              isSelected
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:text-emerald-900'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fuente / Origen Externo (fuera del negocio) *
                    </label>
                    <input
                      type="text"
                      required
                      value={directIncomeSource}
                      onChange={(e) => setDirectIncomeSource(e.target.value)}
                      placeholder="Ej: Otro negocio, Trabajo independiente, Alquiler apartamento, Remesa..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Categoría + Inline Creation */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400" />
                    Categoría *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInlineDirectCat((prev) => !prev)}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {showInlineDirectCat ? 'Cerrar' : '+ Nueva categoría'}
                  </button>
                </div>

                {showInlineDirectCat && (
                  <div className="flex items-center gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <input
                      type="text"
                      value={inlineDirectCatInput}
                      onChange={(e) => setInlineDirectCatInput(e.target.value)}
                      placeholder="Nombre de la nueva categoría..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddInlineDirectCategory}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      Agregar
                    </button>
                  </div>
                )}

                <select
                  value={directCategory}
                  onChange={(e) => setDirectCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {activeCategoriesForDirect.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!activeCategoriesForDirect.includes(directCategory) && directCategory && (
                    <option value={directCategory}>{directCategory}</option>
                  )}
                </select>
              </div>

              {directType === 'GASTO' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Comercio / A quién se pagó (opcional)
                  </label>
                  <input
                    type="text"
                    value={directCounterpartyName}
                    onChange={(e) => setDirectCounterpartyName(e.target.value)}
                    placeholder="Ej: Supermercado, Farmatodo, Estación de servicio..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={directCurrency}
                    onChange={(e) =>
                      setDirectCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monto ({directCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={directAmount}
                    onChange={(e) => setDirectAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Bs/USD
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={directRate}
                    onChange={(e) => setDirectRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              {directPreview.usd > 0 && (
                <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600">Equivalente calculado:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatUSD(directPreview.usd)} · {formatBs(directPreview.bs)}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción / Detalle *
                </label>
                <input
                  type="text"
                  required
                  value={directDescription}
                  onChange={(e) => setDirectDescription(e.target.value)}
                  placeholder={
                    directType === 'INGRESO'
                      ? 'Ej: Cobro de alquiler mes actual, Comisión por servicio...'
                      : 'Ej: Compra semanal de mercado, Consulta médica...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={directDate}
                    onChange={(e) => setDirectDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia (opc.)
                  </label>
                  <input
                    type="text"
                    value={directReference}
                    onChange={(e) => setDirectReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notas adicionales (opcional)
                </label>
                <input
                  type="text"
                  value={directNotes}
                  onChange={(e) => setDirectNotes(e.target.value)}
                  placeholder="Observación personal..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsDirectModalOpen(false);
                    setEditingDirectMovement(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
                    directType === 'INGRESO'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  {editingDirectMovement
                    ? 'Guardar Cambios'
                    : directType === 'INGRESO'
                      ? 'Registrar Ingreso Externo'
                      : 'Registrar Gasto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 6: NUEVO VALE DESDE TESORERÍA DEL NEGOCIO A CUENTA PERSONAL    */}
      {/* =================================================================== */}
      {isValeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Nuevo Vale desde Tesorería a Tu Cuenta Personal
                </h3>
                <p className="text-xs text-slate-500">
                  Registra el vale en Tesorería y Gastos del negocio, descuenta tu sueldo si aplica y acredítalo en tu cuenta personal
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsValeModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmNewVale} className="p-5 space-y-3.5">
              {valeError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {valeError}
                </div>
              )}

              {eligibleValeCommitments.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descontar de Sueldo / Compromiso en Nómina (opcional)
                  </label>
                  <select
                    value={valeCommitmentId}
                    onChange={(e) => {
                      const cmId = e.target.value;
                      setValeCommitmentId(cmId);
                      const cm = eligibleValeCommitments.find((c) => c.id === cmId);
                      if (cm) {
                        const label = cm.workerName?.trim() || cm.title;
                        setValeBeneficiary(label);
                        setValeDescription(`Vale / adelanto - ${label}`);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="">Vale directo sin descontar de compromiso previo</option>
                    {eligibleValeCommitments.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.workerName ? `${cm.workerName} · ` : ''}
                        {cm.title} · Pendiente: {formatUSD(cm.amountUSD)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sale de Tesorería del Negocio *
                  </label>
                  <select
                    required
                    value={valeSourceAccId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setValeSourceAccId(id);
                      const acc = treasuryAccounts.find((a) => a.id === id);
                      if (acc) setValeCurrency(acc.currency);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {treasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {formatNativeBalance(acc)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Entra a Tu Cuenta Personal *
                  </label>
                  <select
                    required
                    value={valeTargetPersonalAccId}
                    onChange={(e) => setValeTargetPersonalAccId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {personalAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {formatNativeBalance(acc)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda
                  </label>
                  <select
                    value={valeCurrency}
                    onChange={(e) =>
                      setValeCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                    <option value="USDT">USDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Monto ({valeCurrency}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={valeAmount}
                    onChange={(e) => setValeAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Bs/USD
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={valeRate}
                    onChange={(e) => setValeRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    A nombre de *
                  </label>
                  <input
                    type="text"
                    required
                    value={valeBeneficiary}
                    onChange={(e) => setValeBeneficiary(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={valeDate}
                    onChange={(e) => setValeDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción / Concepto *
                </label>
                <input
                  type="text"
                  required
                  value={valeDescription}
                  onChange={(e) => setValeDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referencia (opc.)
                  </label>
                  <input
                    type="text"
                    value={valeReference}
                    onChange={(e) => setValeReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notas (opc.)
                  </label>
                  <input
                    type="text"
                    value={valeNotes}
                    onChange={(e) => setValeNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {valePreview.usd > 0 && valePreview.src && valePreview.dst && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Sale de {valePreview.src.name} (Negocio):</span>
                    <span className="font-mono font-bold text-rose-700 tabular-nums">
                      -{formatUSD(valePreview.usd)} ({formatBs(valePreview.bs)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Entra a {valePreview.dst.name} (Personal):</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      +{formatUSD(valePreview.usd)}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsValeModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-amber-400" />
                  Registrar y Acreditar Vale
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* =================================================================== */}
      {/* MODAL 7: PROGRAMAR / EDITAR SUELDO FIJO (PROPIETARIO O EQUIPO)      */}
      {/* =================================================================== */}
      {isOwnerSalaryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingOwnerCommitment
                    ? 'Editar Sueldo / Nómina Programada'
                    : 'Programar Mi Sueldo Fijo'}
                </h3>
                <p className="text-xs text-slate-500">
                  Ajusta el monto, frecuencia o beneficiario en Planificación de Nómina
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOwnerSalaryModalOpen(false);
                  setEditingOwnerCommitment(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOwnerSalaryCommitment} className="p-5 space-y-3.5">
              {ownerCmtError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {ownerCmtError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Concepto / Título *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerCmtTitle}
                    onChange={(e) => setOwnerCmtTitle(e.target.value)}
                    placeholder="Ej: Sueldo Semanal Propietario"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre / Beneficiario *
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerCmtWorkerName}
                    onChange={(e) => setOwnerCmtWorkerName(e.target.value)}
                    placeholder={effectiveOwnerAliases[0] || 'Propietario'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sueldo Base (USD) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={ownerCmtAmountUSD}
                    onChange={(e) => setOwnerCmtAmountUSD(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Próximo Pago *
                  </label>
                  <input
                    type="date"
                    required
                    value={ownerCmtDueDate}
                    onChange={(e) => setOwnerCmtDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Moneda de Pago
                  </label>
                  <select
                    value={ownerCmtCurrency}
                    onChange={(e) =>
                      setOwnerCmtCurrency(e.target.value as TreasuryCommitmentPaymentCurrency)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="EFECTIVO_USD">Efectivo USD ($)</option>
                    <option value="BS">Bolívares (Bs)</option>
                  </select>
                </div>
              </div>

              {ownerCmtCurrency === 'BS' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tipo de Tasa
                    </label>
                    <select
                      value={ownerCmtRateType}
                      onChange={(e) => {
                        const rt = e.target.value as TreasuryCommitmentRateType;
                        setOwnerCmtRateType(rt);
                        if (rt === 'BCV') setOwnerCmtAppliedRate(bcvRate.toFixed(2));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="BCV">Tasa BCV</option>
                      <option value="EURO">Tasa Euro</option>
                      <option value="USDT">Tasa USDT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tasa Bs / USD *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={ownerCmtAppliedRate}
                      onChange={(e) => setOwnerCmtAppliedRate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Frecuencia
                  </label>
                  <select
                    value={ownerCmtRecurrence}
                    onChange={(e) =>
                      setOwnerCmtRecurrence(e.target.value as TreasuryCommitmentRecurrence)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="SEMANAL">Semanal (cada 7 días)</option>
                    <option value="QUINCENAL">Quincenal (cada 15 días)</option>
                    <option value="MENSUAL">Mensual</option>
                    <option value="UNICO">Pago único</option>
                  </select>
                </div>

                {ownerCmtRecurrence !== 'UNICO' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Generación Automática
                    </label>
                    <select
                      value={ownerCmtRecurrenceMode}
                      onChange={(e) =>
                        setOwnerCmtRecurrenceMode(
                          e.target.value as TreasuryCommitmentRecurrenceMode
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="PROGRESIVO">Progresivo (al pagar)</option>
                      <option value="MES_COMPLETO">Todo el mes por adelantado</option>
                    </select>
                  </div>
                )}
              </div>

              {ownerCmtRecurrence !== 'UNICO' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ownerCmtRecurrenceActive}
                      onChange={(e) => setOwnerCmtRecurrenceActive(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                    <span className="text-xs text-slate-700">
                      Mantener serie recurrente activa
                    </span>
                  </label>

                  {editingOwnerCommitment?.recurrenceGroupId && ownerCmtRecurrenceActive && (
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ownerCmtPropagateSeries}
                        onChange={(e) => setOwnerCmtPropagateSeries(e.target.checked)}
                        className="rounded border-emerald-400 text-emerald-700"
                      />
                      <span className="text-xs text-emerald-900 font-medium">
                        Aplicar nuevo sueldo y cambios a los próximos pagos pendientes de esta serie
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  value={ownerCmtNotes}
                  onChange={(e) => setOwnerCmtNotes(e.target.value)}
                  placeholder="Ej: Sueldo semanal propietario, se cobra los sábados..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsOwnerSalaryModalOpen(false);
                    setEditingOwnerCommitment(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-amber-400" />
                  {editingOwnerCommitment ? 'Guardar Cambios' : 'Programar Sueldo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
