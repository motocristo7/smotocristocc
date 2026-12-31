import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DebtPriority,
  ExpensePaymentCurrency,
  ExpensePaymentMethod,
  TreasuryAccount,
  TreasuryAccountGroup,
  TreasuryCommitment,
  TreasuryCommitmentCategory,
  TreasuryCommitmentDisplayStatus,
  TreasuryCommitmentPaymentCurrency,
  TreasuryCommitmentRateType,
  TreasuryCommitmentRecurrence,
  TreasuryCommitmentRecurrenceMode,
  TreasuryAutoDeductMode,
  TreasuryMovement,
  TreasuryMovementType,
} from '../../types';
import { formatUSD, formatBs, buildTreasuryBalancesWhatsAppMessage } from '../../utils/whatsapp';
import {
  buildTelegramDailySummaryMessage,
  isTelegramConfigured,
  sendTelegramMessage,
} from '../../utils/telegram';
import { fetchOfficialEuroBcvRate } from '../../services/bcvService';
import {
  formatScheduledSettlementVenezuela,
  isPendingTreasurySettlement,
} from '../../utils/treasurySettlement';
import {
  selectActiveRecurringPayrollIds,
  shouldIncludeCommitmentInPayrollList,
} from '../../utils/payrollCommitments';
import {
  DEFAULT_DAILY_POS_TITLE,
  DEFAULT_DAILY_POS_USD,
  DEFAULT_MONTHLY_POS_TITLE,
  getAutoPosNoticeItems,
  getDefaultBanescoPosAccount,
  isAutoPosMovement,
} from '../../utils/autoPosCharges';
import { TreasuryDebtsSection } from './TreasuryDebtsSection';
import { PersonalTreasurySection } from './PersonalTreasurySection';
import {
  Landmark,
  Wallet,
  CalendarClock,
  TrendingUp,
  Users,
  Banknote,
  Building2,
  Coins,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  Pencil,
  Trash2,
  X,
  Check,
  ShieldCheck,
  Truck,
  Sparkles,
  PiggyBank,
  RefreshCw,
  UserCheck,
  FolderPlus,
  ArrowLeftRight,
  Repeat,
  DollarSign,
  Smartphone,
  CreditCard,
  MessageSquare,
  Send,
} from 'lucide-react';

const WEEKDAY_OPTIONS: Array<{ day: number; short: string; full: string; plural: string }> = [
  { day: 1, short: 'Lun', full: 'Lunes', plural: 'Lunes' },
  { day: 2, short: 'Mar', full: 'Martes', plural: 'Martes' },
  { day: 3, short: 'Mié', full: 'Miércoles', plural: 'Miércoles' },
  { day: 4, short: 'Jue', full: 'Jueves', plural: 'Jueves' },
  { day: 5, short: 'Vie', full: 'Viernes', plural: 'Viernes' },
  { day: 6, short: 'Sáb', full: 'Sábado', plural: 'Sábados' },
  { day: 0, short: 'Dom', full: 'Domingo', plural: 'Domingos' },
];

const SHORT_MONTHS_ES = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

const getLocalTodayYMD = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const parseLocalYMD = (ymd: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || '').trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return isNaN(d.getTime()) ? null : d;
};

const formatLocalYMD = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;

const getDayOfWeekYMD = (ymd: string): number => {
  const d = parseLocalYMD(ymd);
  return d ? d.getDay() : new Date().getDay();
};

const alignDateToNextWeekday = (baseYmd: string, targetDay: number): string => {
  const base = parseLocalYMD(baseYmd) || new Date();
  const currentDay = base.getDay();
  const delta = (targetDay - currentDay + 7) % 7;
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta, 12, 0, 0);
  return formatLocalYMD(next);
};

const formatShortSpanishDate = (ymd: string): string => {
  const d = parseLocalYMD(ymd);
  if (!d) return ymd;
  const wd = WEEKDAY_OPTIONS.find((w) => w.day === d.getDay())?.short || '';
  return `${wd} ${d.getDate()} ${SHORT_MONTHS_ES[d.getMonth()]}`;
};

const previewUpcomingRecurrenceDates = (
  startYmd: string,
  freq: TreasuryCommitmentRecurrence,
  count: number = 4
): string[] => {
  const start = parseLocalYMD(startYmd);
  if (!start || freq === 'UNICO') return [];
  const results: string[] = [formatLocalYMD(start)];
  let cursor = new Date(start.getTime());
  const anchorDay = start.getDate();
  for (let i = 1; i < count; i += 1) {
    if (freq === 'DIARIO') {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1, 12, 0, 0);
    } else if (freq === 'SEMANAL') {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7, 12, 0, 0);
    } else if (freq === 'QUINCENAL') {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 14, 12, 0, 0);
    } else if (freq === 'MENSUAL') {
      const nextMonthFirst = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12, 0, 0);
      const lastDayOfNextMonth = new Date(
        nextMonthFirst.getFullYear(),
        nextMonthFirst.getMonth() + 1,
        0,
        12,
        0,
        0
      ).getDate();
      cursor = new Date(
        nextMonthFirst.getFullYear(),
        nextMonthFirst.getMonth(),
        Math.min(anchorDay, lastDayOfNextMonth),
        12,
        0,
        0
      );
    }
    results.push(formatLocalYMD(cursor));
  }
  return results;
};

const getCommitmentRecurrenceBadgeText = (cm: TreasuryCommitment): string | null => {
  const freq: TreasuryCommitmentRecurrence =
    cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
  if (freq === 'UNICO') return null;
  if (cm.recurrenceActive === false) return 'Repetición pausada';
  if (freq === 'DIARIO') return 'Diario automático';
  if (freq === 'SEMANAL') {
    const wd = cm.recurrenceDayOfWeek ?? getDayOfWeekYMD(cm.dueDate);
    const label = WEEKDAY_OPTIONS.find((w) => w.day === wd)?.plural || 'Semanal';
    return `Semanal (${label})`;
  }
  if (freq === 'QUINCENAL') return 'Quincenal (c/14 días)';
  return 'Mensual automático';
};

const ACCOUNT_GROUP_META: Record<
  TreasuryAccountGroup,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    barColor: string;
    badgeBg: string;
    badgeText: string;
    iconBg: string;
  }
> = {
  EFECTIVO: {
    label: 'Efectivo',
    shortLabel: 'Efectivo',
    icon: Banknote,
    barColor: 'bg-emerald-500',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-700',
    iconBg: 'bg-emerald-50 text-emerald-600',
  },
  BANCO_NACIONAL: {
    label: 'Bancos Nacionales',
    shortLabel: 'Bancos Nacionales',
    icon: Building2,
    barColor: 'bg-blue-500',
    badgeBg: 'bg-blue-50 border-blue-200',
    badgeText: 'text-blue-700',
    iconBg: 'bg-blue-50 text-blue-600',
  },
  BILLETERA_DIVISAS: {
    label: 'Billeteras Digitales / Divisas',
    shortLabel: 'Billeteras / Divisas',
    icon: Coins,
    barColor: 'bg-amber-500',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-800',
    iconBg: 'bg-amber-50 text-amber-600',
  },
};

const COMMITMENT_CATEGORY_META: Record<
  string,
  { label: string; shortLabel: string; chipClass: string }
> = {
  GASTOS_FIJOS: {
    label: 'Gastos Fijos',
    shortLabel: 'Gastos Fijos',
    chipClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  NOMINA_SUELDOS: {
    label: 'Nómina / Sueldos',
    shortLabel: 'Nómina/Sueldos',
    chipClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  PROVEEDORES: {
    label: 'Proveedores',
    shortLabel: 'Proveedores',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function getCommitmentCategoryMeta(category: string): {
  label: string;
  shortLabel: string;
  chipClass: string;
} {
  if (COMMITMENT_CATEGORY_META[category]) {
    return COMMITMENT_CATEGORY_META[category];
  }
  const clean = (category || 'Otros').trim() || 'Otros';
  return {
    label: clean,
    shortLabel: clean,
    chipClass: 'bg-teal-50 text-teal-800 border-teal-200',
  };
}

const COMMITMENT_RATE_META: Record<
  TreasuryCommitmentRateType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  BCV: {
    label: 'Tasa BCV',
    shortLabel: 'BCV',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  EURO: {
    label: 'Tasa Euro',
    shortLabel: 'Euro',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  USDT: {
    label: 'Tasa USDT',
    shortLabel: 'USDT',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const LAST_EURO_RATE_KEY = 'servimotos_last_euro_rate';
const LAST_USDT_RATE_KEY = 'servimotos_last_usdt_rate';

function getSavedCommitmentRate(
  rateType: TreasuryCommitmentRateType,
  fallbackBcvRate: number
): number | null {
  if (rateType === 'BCV') return fallbackBcvRate;
  try {
    const key = rateType === 'EURO' ? LAST_EURO_RATE_KEY : LAST_USDT_RATE_KEY;
    const raw = localStorage.getItem(key);
    const parsed = raw ? parseFloat(raw) : NaN;
    if (!isNaN(parsed) && parsed > 0) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveCommitmentRatePreference(rateType: TreasuryCommitmentRateType, rate: number): void {
  if (rateType === 'BCV' || !rate || rate <= 0) return;
  try {
    const key = rateType === 'EURO' ? LAST_EURO_RATE_KEY : LAST_USDT_RATE_KEY;
    localStorage.setItem(key, String(rate));
  } catch {
    // ignore storage errors
  }
}

function getEffectiveCommitmentBsRate(cm: TreasuryCommitment, currentBcvRate: number): number {
  const rateType: TreasuryCommitmentRateType = cm.exchangeRateType || 'BCV';
  if (cm.isPaid) {
    return cm.appliedExchangeRate && cm.appliedExchangeRate > 0
      ? cm.appliedExchangeRate
      : cm.bcvRate || currentBcvRate;
  }
  if (rateType === 'BCV') {
    return currentBcvRate;
  }
  return cm.appliedExchangeRate && cm.appliedExchangeRate > 0
    ? cm.appliedExchangeRate
    : cm.bcvRate || currentBcvRate;
}

function formatNativeBalance(currency: 'USD' | 'BS' | 'USDT', amount: number): string {
  const num = Number(amount) || 0;
  if (currency === 'BS') {
    return `Bs. ${num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === 'USDT') {
    return `${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`;
  }
  return formatUSD(num);
}

function getDaysUntilDue(dueDate: string): number {
  if (!dueDate) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const parsed = new Date(`${dueDate}T00:00:00`);
  if (isNaN(parsed.getTime())) return 999;
  return Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getCommitmentDisplayStatus(commitment: TreasuryCommitment): {
  status: TreasuryCommitmentDisplayStatus;
  daysLeft: number;
  label: string;
  shortLabel: string;
  textClass: string;
  badgeClass: string;
} {
  if (commitment.isPaid) {
    return {
      status: 'PAGADO',
      daysLeft: 0,
      label: 'Pagado',
      shortLabel: 'Pagado',
      textClass: 'text-emerald-700',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  const daysLeft = getDaysUntilDue(commitment.dueDate);
  if (daysLeft < 0) {
    return {
      status: 'PROXIMO_VENCER',
      daysLeft,
      label: `Vencido (${Math.abs(daysLeft)}d)`,
      shortLabel: `Vencido ${Math.abs(daysLeft)}d`,
      textClass: 'text-rose-700',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (daysLeft <= 5) {
    return {
      status: 'PROXIMO_VENCER',
      daysLeft,
      label: daysLeft === 0 ? 'Vence hoy' : `Próximo a vencer (${daysLeft}d)`,
      shortLabel: daysLeft === 0 ? 'Vence hoy' : `Vence en ${daysLeft}d`,
      textClass: 'text-amber-700',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    status: 'PENDIENTE',
    daysLeft,
    label: 'Pendiente',
    shortLabel: 'Pendiente',
    textClass: 'text-slate-600',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export const TreasuryFinanceView: React.FC = () => {
  const {
    settings,
    sales,
    serviceOrders,
    expenses,
    setCurrentView,
    pendingCreditSales,
    totalAccountsReceivableUSD,
    totalAccountsReceivableBs,
    purchaseOrders,
    technicians,
    expenseCategories,
    addExpenseCategory,
    deleteExpenseCategory,
    incomeCategories,
    addIncomeCategory,
    deleteIncomeCategory,
    commitmentCategories,
    addCommitmentCategory,
    deleteCommitmentCategory,
    treasuryAccounts,
    personalAccounts,
    treasuryCommitments,
    treasuryMovements,
    treasuryDebts,
    initializeDefaultTreasuryAccounts,
    addTreasuryAccount,
    updateTreasuryAccount,
    deleteTreasuryAccount,
    addTreasuryCommitment,
    updateTreasuryCommitment,
    deleteTreasuryCommitment,
    findDuplicateTreasuryCommitment,
    syncRecurringCommitments,
    markCommitmentPaidFromAccount,
    recordTreasuryMovement,
    recordUsdtPurchase,
    recordCashUsdPurchase,
    recordUsdtSale,
    recordBankTransfer,
    updateTreasuryMovement,
    reconcileAutoPosMovement,
    reconcilePendingAutoPosCommitment,
    deleteTreasuryMovement,
    settlePendingTreasuryMovement,
    importUnpaidPurchaseOrdersToCommitments,
    totalLiquidityUSD,
    totalLiquidityBs,
    personalAccountsTotalUSD,
    pendingCommitmentsUSD,
    pendingCommitmentsBs,
    projectedFreeBalanceUSD,
    projectedFreeBalanceBs,
    setWhatsappModalData,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const todayStr = getLocalTodayYMD();
  const [activeTreasurySection, setActiveTreasurySection] = useState<'BUSINESS' | 'PERSONAL'>(
    'BUSINESS'
  );
  const activeOwnerDebtsSummary = useMemo(() => {
    const active = treasuryDebts.filter(
      (d) =>
        (Boolean(d.isPersonalOwnerLoan) || Boolean(d.linkedPersonalAccountId)) &&
        d.status !== 'PAGADA' &&
        d.remainingAmountUSD > 0.009
    );
    const total =
      Math.round(active.reduce((s, d) => s + (Number(d.remainingAmountUSD) || 0), 0) * 100) / 100;
    return { count: active.length, total };
  }, [treasuryDebts]);

  // Notifications / inline feedback
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const [isSendingTelegramSummary, setIsSendingTelegramSummary] = useState(false);

  const showBanner = (type: 'success' | 'info' | 'error', message: string) => {
    setFeedbackBanner({ type, message });
    setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  // Commitment table filters
  const [commitmentCategoryFilter, setCommitmentCategoryFilter] = useState<
    'ALL' | TreasuryCommitmentCategory
  >('ALL');
  const [commitmentStatusFilter, setCommitmentStatusFilter] = useState<
    'ALL' | 'PENDING' | 'PAID'
  >('ALL');

  // Movement table filters
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    'ALL' | TreasuryMovementType
  >('ALL');
  const [movementAccountFilter, setMovementAccountFilter] = useState<string>('ALL');
  const [movementSearch, setMovementSearch] = useState('');

  // Account Form Modal
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<TreasuryAccount | null>(null);
  const [accName, setAccName] = useState('');
  const [accGroup, setAccGroup] = useState<TreasuryAccountGroup>('EFECTIVO');
  const [accCurrency, setAccCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [accNativeBalance, setAccNativeBalance] = useState('');
  const [accInstitution, setAccInstitution] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [accError, setAccError] = useState('');

  // Commitment Form Modal
  const [isCommitmentModalOpen, setIsCommitmentModalOpen] = useState(false);
  const [editingCommitment, setEditingCommitment] = useState<TreasuryCommitment | null>(null);
  const [cmtTitle, setCmtTitle] = useState('');
  const [cmtWorkerName, setCmtWorkerName] = useState('');
  const [cmtCategory, setCmtCategory] = useState<TreasuryCommitmentCategory>('GASTOS_FIJOS');
  const [cmtDueDate, setCmtDueDate] = useState(todayStr);
  const [cmtAmountUSD, setCmtAmountUSD] = useState('');
  const [cmtReservedUSD, setCmtReservedUSD] = useState('');
  const [cmtPaymentCurrency, setCmtPaymentCurrency] =
    useState<TreasuryCommitmentPaymentCurrency>('EFECTIVO_USD');
  const [cmtRateType, setCmtRateType] = useState<TreasuryCommitmentRateType>('BCV');
  const [cmtAppliedRate, setCmtAppliedRate] = useState('');
  const [isFetchingEuroRate, setIsFetchingEuroRate] = useState(false);
  const [euroFetchHint, setEuroFetchHint] = useState('');
  const [cmtRecurrenceFreq, setCmtRecurrenceFreq] =
    useState<TreasuryCommitmentRecurrence>('UNICO');
  const [cmtRecurrenceMode, setCmtRecurrenceMode] =
    useState<TreasuryCommitmentRecurrenceMode>('PROGRESIVO');
  const [cmtRecurrenceActive, setCmtRecurrenceActive] = useState(true);
  const [cmtPropagateSeries, setCmtPropagateSeries] = useState(true);
  const [cmtIsAutoPosCharge, setCmtIsAutoPosCharge] = useState(false);
  const [cmtAutoDeductOnOpen, setCmtAutoDeductOnOpen] = useState(false);
  const [cmtAutoDeductAccountId, setCmtAutoDeductAccountId] = useState('');
  const [cmtAutoDeductMode, setCmtAutoDeductMode] =
    useState<TreasuryAutoDeductMode>('AUTO_DEDUCT');
  const [cmtIsFixedBsAmount, setCmtIsFixedBsAmount] = useState(false);
  const [cmtFixedAmountBs, setCmtFixedAmountBs] = useState('');
  const [cmtNotes, setCmtNotes] = useState('');
  const [cmtError, setCmtError] = useState('');

  // Auto-POS notice banner session dismissal + Reconciliation Modal
  const autoPosDismissKey = `smcc_autopos_banner_dismissed_${todayStr}`;
  const [autoPosBannerDismissed, setAutoPosBannerDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(autoPosDismissKey) === '1';
    } catch {
      return false;
    }
  });
  const [reconcilingMovement, setReconcilingMovement] = useState<TreasuryMovement | null>(null);
  const [reconcilingCommitment, setReconcilingCommitment] = useState<TreasuryCommitment | null>(null);
  const [recActualBs, setRecActualBs] = useState('');
  const [recAccountId, setRecAccountId] = useState('');
  const [recDate, setRecDate] = useState(todayStr);
  const [recReference, setRecReference] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [recError, setRecError] = useState('');

  // Pay Commitment Modal (select account to deduct from)
  const [payingCommitment, setPayingCommitment] = useState<TreasuryCommitment | null>(null);
  const [payAccountId, setPayAccountId] = useState('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payReference, setPayReference] = useState('');
  const [paySyncExpense, setPaySyncExpense] = useState(true);
  const [payRateType, setPayRateType] = useState<TreasuryCommitmentRateType>('BCV');
  const [payAppliedRate, setPayAppliedRate] = useState('');
  const [isFetchingPayEuroRate, setIsFetchingPayEuroRate] = useState(false);
  const [payError, setPayError] = useState('');

  // Reserve allocation Modal (Apartar monto para cobertura)
  const [reservingCommitment, setReservingCommitment] = useState<TreasuryCommitment | null>(null);
  const [reserveInput, setReserveInput] = useState('');

  // New Movement Modal (Registrar Nuevo Gasto, Ingreso, Compra o Venta de USDT)
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [movType, setMovType] = useState<'INGRESO' | 'GASTO' | 'COMPRA_USDT' | 'VENTA_USDT'>('GASTO');
  const [movAccountId, setMovAccountId] = useState('');
  const [movDate, setMovDate] = useState(todayStr);
  const [movCategory, setMovCategory] = useState('Servicios Básicos');
  const [movDescription, setMovDescription] = useState('');
  const [movBeneficiary, setMovBeneficiary] = useState('');
  const [movInputCurrency, setMovInputCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [movAmountInput, setMovAmountInput] = useState('');
  const [movReference, setMovReference] = useState('');
  const [movSyncExpense, setMovSyncExpense] = useState(true);
  const [movIsSalaryAdvance, setMovIsSalaryAdvance] = useState(false);
  const [movLinkedCommitmentId, setMovLinkedCommitmentId] = useState('');
  const [movCreditPersonalAccountId, setMovCreditPersonalAccountId] = useState('');
  const [movPaymentKey, setMovPaymentKey] = useState<
    'PAGO_MOVIL' | 'TRANSFERENCIA' | 'TARJETA' | 'EFECTIVO_USD' | 'EFECTIVO_BS' | 'USDT'
  >('EFECTIVO_USD');
  const [movIncludeBankCommission, setMovIncludeBankCommission] = useState(true);
  const [movBankCommissionMode, setMovBankCommissionMode] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [movBankCommissionInput, setMovBankCommissionInput] = useState('0.3');
  const [movError, setMovError] = useState('');
  const [showInlineNewMovCat, setShowInlineNewMovCat] = useState(false);
  const [inlineNewMovCatName, setInlineNewMovCatName] = useState('');

  // Ingresar USDT (Compra de USDT descontando Bs de una cuenta de tesorería)
  const [quickUsdtCardInput, setQuickUsdtCardInput] = useState('');
  const [usdtTargetAccountId, setUsdtTargetAccountId] = useState('');
  const [usdtSourceAccountId, setUsdtSourceAccountId] = useState('');
  const [usdtSpentBsInput, setUsdtSpentBsInput] = useState('');
  const [usdtPurchasedInput, setUsdtPurchasedInput] = useState('');
  const [usdtDate, setUsdtDate] = useState(todayStr);
  const [usdtReference, setUsdtReference] = useState('');
  const [usdtNotes, setUsdtNotes] = useState('');

  // Vender USDT (Venta de USDT desde Binance / Billetera sumando el dinero a una cuenta de tesorería)
  const [usdtSaleSourceAccountId, setUsdtSaleSourceAccountId] = useState('');
  const [usdtSaleTargetAccountId, setUsdtSaleTargetAccountId] = useState('');
  const [usdtSoldInput, setUsdtSoldInput] = useState('');
  const [usdtReceivedInput, setUsdtReceivedInput] = useState('');
  const [usdtSaleDate, setUsdtSaleDate] = useState(todayStr);
  const [usdtSaleReference, setUsdtSaleReference] = useState('');
  const [usdtSaleNotes, setUsdtSaleNotes] = useState('');

  // Transferencia entre Bancos Nacionales (incluye Bancos del Negocio y Cuentas Personales como Bancamiga)
  const [isBankTransferModalOpen, setIsBankTransferModalOpen] = useState(false);
  const [transferSourceAccountId, setTransferSourceAccountId] = useState('');
  const [transferTargetAccountId, setTransferTargetAccountId] = useState('');
  const [transferInputCurrency, setTransferInputCurrency] = useState<'BS' | 'USD'>('BS');
  const [transferAmountInput, setTransferAmountInput] = useState('');
  const [transferCommissionMode, setTransferCommissionMode] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [transferCommissionInput, setTransferCommissionInput] = useState('');
  const [transferDate, setTransferDate] = useState(todayStr);
  const [transferReference, setTransferReference] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState('');
  const [transferRegisterAsOwnerDebt, setTransferRegisterAsOwnerDebt] = useState(true);
  const [transferOwnerDebtMode, setTransferOwnerDebtMode] = useState<'NEW' | 'EXISTING'>('NEW');
  const [transferTargetDebtId, setTransferTargetDebtId] = useState('');
  const [transferDebtTitle, setTransferDebtTitle] = useState('');
  const [transferDebtPriority, setTransferDebtPriority] = useState<DebtPriority>('ALTA');
  const [transferDebtDueDate, setTransferDebtDueDate] = useState('');
  const [transferBusinessToPersonalMode, setTransferBusinessToPersonalMode] = useState<
    'DEBT_PAYMENT' | 'TRANSFER'
  >('DEBT_PAYMENT');

  // Compra de Dólares en Efectivo (descontando monto de cualquier cuenta de tesorería)
  const [quickCashUsdCardInput, setQuickCashUsdCardInput] = useState('');
  const [isCashUsdModalOpen, setIsCashUsdModalOpen] = useState(false);
  const [cashUsdTargetAccountId, setCashUsdTargetAccountId] = useState('');
  const [cashUsdSourceAccountId, setCashUsdSourceAccountId] = useState('');
  const [cashUsdSpentInput, setCashUsdSpentInput] = useState('');
  const [cashUsdPurchasedInput, setCashUsdPurchasedInput] = useState('');
  const [cashUsdDate, setCashUsdDate] = useState(todayStr);
  const [cashUsdPaymentChannel, setCashUsdPaymentChannel] = useState<
    'TRANSFERENCIA_MISMO_BANCO' | 'PAGO_MOVIL'
  >('TRANSFERENCIA_MISMO_BANCO');
  const [cashUsdIncludeCommission, setCashUsdIncludeCommission] = useState(false);
  const [cashUsdCommissionMode, setCashUsdCommissionMode] = useState<'PERCENT' | 'AMOUNT'>(
    'PERCENT'
  );
  const [cashUsdCommissionInput, setCashUsdCommissionInput] = useState('0.3');
  const [cashUsdReference, setCashUsdReference] = useState('');
  const [cashUsdNotes, setCashUsdNotes] = useState('');
  const [cashUsdError, setCashUsdError] = useState('');

  // Edit Existing Movement Modal (Editar Movimiento Reciente de Tesorería)
  const [editingMovement, setEditingMovement] = useState<TreasuryMovement | null>(null);
  const [editMovType, setEditMovType] = useState<TreasuryMovementType>('GASTO');
  const [editMovAccountId, setEditMovAccountId] = useState('');
  const [editMovDate, setEditMovDate] = useState(todayStr);
  const [editMovCategory, setEditMovCategory] = useState('');
  const [editMovDescription, setEditMovDescription] = useState('');
  const [editMovInputCurrency, setEditMovInputCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [editMovAmountInput, setEditMovAmountInput] = useState('');
  const [editMovBcvRate, setEditMovBcvRate] = useState('');
  const [editMovReference, setEditMovReference] = useState('');
  const [editMovNotes, setEditMovNotes] = useState('');
  const [editMovError, setEditMovError] = useState('');

  const openEditMovementModal = (mv: TreasuryMovement) => {
    const linkedAcc = treasuryAccounts.find((a) => a.id === mv.accountId);
    const defaultCurr: 'USD' | 'BS' | 'USDT' = linkedAcc?.currency || 'USD';
    const initialAmt =
      defaultCurr === 'BS' ? Number(mv.amountBs || 0) : Number(mv.amountUSD || 0);
    setEditingMovement(mv);
    setEditMovType(mv.type);
    setEditMovAccountId(mv.accountId || treasuryAccounts[0]?.id || '');
    setEditMovDate(mv.date || todayStr);
    setEditMovCategory(mv.category || '');
    setEditMovDescription(mv.description || '');
    setEditMovInputCurrency(defaultCurr);
    setEditMovAmountInput(initialAmt > 0 ? String(Math.round(initialAmt * 100) / 100) : '');
    setEditMovBcvRate(String(mv.bcvRate > 0 ? mv.bcvRate : bcvRate));
    setEditMovReference(mv.reference || '');
    setEditMovNotes(mv.notes || '');
    setEditMovError('');
  };

  const handleEditMovementAccountChange = (nextAccId: string) => {
    setEditMovAccountId(nextAccId);
    const nextAcc = treasuryAccounts.find((a) => a.id === nextAccId);
    const rateNum = parseFloat(editMovBcvRate) || bcvRate;
    const currentVal = parseFloat(editMovAmountInput) || 0;
    if (nextAcc && nextAcc.currency !== editMovInputCurrency) {
      if (currentVal > 0 && rateNum > 0) {
        if (editMovInputCurrency === 'BS' && nextAcc.currency !== 'BS') {
          setEditMovAmountInput((currentVal / rateNum).toFixed(2));
        } else if (editMovInputCurrency !== 'BS' && nextAcc.currency === 'BS') {
          setEditMovAmountInput((currentVal * rateNum).toFixed(2));
        }
      }
      setEditMovInputCurrency(nextAcc.currency);
    }
  };

  const handleSaveEditMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMovement) return;
    setEditMovError('');

    if (!editMovAccountId) {
      setEditMovError('Selecciona la cuenta o banco.');
      return;
    }
    const amt = parseFloat(editMovAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setEditMovError('Ingresa un monto válido mayor a 0.');
      return;
    }
    if (!editMovDescription.trim()) {
      setEditMovError('Ingresa el concepto o descripción del movimiento.');
      return;
    }
    const parsedRate = parseFloat(editMovBcvRate);
    const effectiveRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : bcvRate;

    const result = updateTreasuryMovement(editingMovement.id, {
      date: editMovDate || todayStr,
      type: editMovType,
      accountId: editMovAccountId,
      category: editMovCategory.trim() || editingMovement.category,
      description: editMovDescription.trim(),
      amountInput: amt,
      inputCurrency: editMovInputCurrency,
      bcvRate: effectiveRate,
      reference: editMovReference.trim() || undefined,
      notes: editMovNotes.trim() || undefined,
    });

    if (!result) {
      setEditMovError('No se pudo actualizar el movimiento. Verifica la cuenta y el monto.');
      return;
    }

    const accountSwitchMsg = result.previousAccount
      ? ` Saldo revertido en ${result.previousAccount.name} y aplicado en ${result.account.name}.`
      : ` Saldo recalculado en ${result.account.name}.`;

    setEditingMovement(null);
    showBanner(
      'success',
      `Movimiento ${result.movement.movementNumber} actualizado.${accountSwitchMsg}`
    );
  };

  // Inline new category inside Commitment modal
  const [showInlineNewCmtCat, setShowInlineNewCmtCat] = useState(false);
  const [inlineNewCmtCatName, setInlineNewCmtCatName] = useState('');

  // Unified Category Manager Modal (Gastos / Ingresos-Registros / Pagos Planificados)
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [catManagerTab, setCatManagerTab] = useState<'GASTO' | 'INGRESO' | 'COMPROMISO'>('GASTO');
  const [newCatManagerInput, setNewCatManagerInput] = useState('');
  const [catManagerFeedback, setCatManagerFeedback] = useState<string | null>(null);

  const defaultExpenseCatSet = useMemo(
    () => new Set(DEFAULT_EXPENSE_CATEGORIES.map((c) => c.toLowerCase())),
    []
  );
  const defaultIncomeCatSet = useMemo(
    () => new Set(DEFAULT_INCOME_CATEGORIES.map((c) => c.toLowerCase())),
    []
  );

  // Live Account Breakdown (grouped into Efectivo, Bancos Nacionales, Billeteras Digitales/Divisas)
  const accountBreakdown = useMemo(() => {
    const computeLiveUSD = (acc: TreasuryAccount) => {
      const nativeBal = Number(acc.nativeBalance) || 0;
      if (acc.currency === 'BS') {
        return Math.round((nativeBal / bcvRate) * 100) / 100;
      }
      return Math.round(nativeBal * 100) / 100;
    };

    const groups: Array<{
      group: TreasuryAccountGroup;
      accounts: Array<TreasuryAccount & { liveUSD: number }>;
      totalUSD: number;
      sharePct: number;
    }> = (['EFECTIVO', 'BANCO_NACIONAL', 'BILLETERA_DIVISAS'] as TreasuryAccountGroup[]).map(
      (grp) => {
        const accs = treasuryAccounts
          .filter((a) => a.group === grp)
          .map((a) => ({ ...a, liveUSD: computeLiveUSD(a) }));
        const totalUSD =
          Math.round(accs.reduce((sum, a) => sum + a.liveUSD, 0) * 100) / 100;
        const positiveLiquidity = treasuryAccounts.reduce(
          (s, a) => s + Math.max(0, computeLiveUSD(a)),
          0
        );
        const sharePct =
          positiveLiquidity > 0
            ? Math.round((Math.max(0, totalUSD) / positiveLiquidity) * 1000) / 10
            : 0;
        return {
          group: grp,
          accounts: accs,
          totalUSD,
          sharePct,
        };
      }
    );

    return groups;
  }, [treasuryAccounts, bcvRate]);

  // Unpaid purchase orders available to import
  const unimportedUnpaidPurchaseCount = useMemo(() => {
    const linked = new Set(
      treasuryCommitments.map((c) => c.linkedPurchaseOrderId).filter(Boolean)
    );
    return purchaseOrders.filter(
      (po) =>
        Math.max(0, po.totalUSD - (po.paidAmountUSD || 0)) > 0.01 &&
        !linked.has(po.id)
    ).length;
  }, [purchaseOrders, treasuryCommitments]);

  const activePayrollCommitmentIds = useMemo(
    () => selectActiveRecurringPayrollIds(treasuryCommitments, todayStr),
    [treasuryCommitments, todayStr]
  );

  // Filtered commitments table
  const filteredCommitments = useMemo(() => {
    return treasuryCommitments.filter((cm) => {
      if (
        commitmentCategoryFilter !== 'ALL' &&
        cm.category !== commitmentCategoryFilter
      ) {
        return false;
      }
      if (commitmentStatusFilter === 'PENDING' && cm.isPaid) return false;
      if (commitmentStatusFilter === 'PAID' && !cm.isPaid) return false;
      if (
        commitmentStatusFilter !== 'PAID' &&
        !shouldIncludeCommitmentInPayrollList(cm, activePayrollCommitmentIds)
      ) {
        return false;
      }
      return true;
    });
  }, [
    treasuryCommitments,
    commitmentCategoryFilter,
    commitmentStatusFilter,
    activePayrollCommitmentIds,
  ]);

  const urgentCommitmentsCount = useMemo(() => {
    return treasuryCommitments.filter(
      (cm) =>
        !cm.isPaid &&
        shouldIncludeCommitmentInPayrollList(cm, activePayrollCommitmentIds) &&
        getDaysUntilDue(cm.dueDate) <= 5
    ).length;
  }, [treasuryCommitments, activePayrollCommitmentIds]);

  const activeRecurringSeriesCount = useMemo(() => {
    const groups = new Set<string>();
    treasuryCommitments.forEach((cm) => {
      const freq: TreasuryCommitmentRecurrence =
        cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
      if (freq !== 'UNICO' && cm.recurrenceActive !== false) {
        groups.add(cm.recurrenceGroupId || cm.id);
      }
    });
    return groups.size;
  }, [treasuryCommitments]);

  // Monthly Coverage Progress (Progreso de Cobertura Mensual)
  const coverageStats = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}`;

    // Use commitments of current month + any unpaid commitments carried over,
    // keeping only one active unpaid occurrence per recurring payroll series
    const monthCommitments = treasuryCommitments.filter(
      (cm) =>
        shouldIncludeCommitmentInPayrollList(cm, activePayrollCommitmentIds) &&
        ((cm.dueDate || '').startsWith(currentMonthPrefix) || !cm.isPaid)
    );

    const targetList =
      monthCommitments.length > 0 ? monthCommitments : treasuryCommitments;

    const totalMonthlyUSD =
      Math.round(
        targetList.reduce((s, cm) => s + (Number(cm.amountUSD) || 0), 0) * 100
      ) / 100;
    const paidUSD =
      Math.round(
        targetList
          .filter((cm) => cm.isPaid)
          .reduce((s, cm) => s + (Number(cm.amountUSD) || 0), 0) * 100
      ) / 100;
    const explicitlyReservedUSD =
      Math.round(
        targetList
          .filter((cm) => !cm.isPaid)
          .reduce(
            (s, cm) =>
              s + Math.min(cm.amountUSD, Math.max(0, Number(cm.reservedUSD) || 0)),
            0
          ) * 100
      ) / 100;
    const pendingTotalUSD =
      Math.round(
        targetList
          .filter((cm) => !cm.isPaid)
          .reduce((s, cm) => s + (Number(cm.amountUSD) || 0), 0) * 100
      ) / 100;

    // Effective covered amount combines already paid + available liquidity up to total commitments
    const liquidityBackedUSD = Math.min(
      pendingTotalUSD,
      Math.max(0, totalLiquidityUSD)
    );
    const effectiveCoveredUSD =
      Math.round((paidUSD + liquidityBackedUSD) * 100) / 100;
    const uncoveredUSD =
      Math.round(Math.max(0, totalMonthlyUSD - effectiveCoveredUSD) * 100) / 100;

    const coveragePercent =
      totalMonthlyUSD > 0
        ? Math.min(100, Math.round((effectiveCoveredUSD / totalMonthlyUSD) * 100))
        : totalLiquidityUSD > 0
          ? 100
          : 0;
    const paidPercent =
      totalMonthlyUSD > 0
        ? Math.min(100, Math.round((paidUSD / totalMonthlyUSD) * 100))
        : 0;

    const byCategory = commitmentCategories.map((catItem) => {
      const cat = catItem.id;
      const items = targetList.filter((cm) => cm.category === cat);
      const total =
        Math.round(items.reduce((s, c) => s + (Number(c.amountUSD) || 0), 0) * 100) /
        100;
      const paid =
        Math.round(
          items
            .filter((c) => c.isPaid)
            .reduce((s, c) => s + (Number(c.amountUSD) || 0), 0) * 100
        ) / 100;
      const reserved =
        Math.round(
          items
            .filter((c) => !c.isPaid)
            .reduce(
              (s, c) =>
                s + Math.min(c.amountUSD, Math.max(0, Number(c.reservedUSD) || 0)),
              0
            ) * 100
        ) / 100;
      const pct =
        total > 0 ? Math.min(100, Math.round(((paid + reserved) / total) * 100)) : 0;
      return {
        category: cat,
        label: getCommitmentCategoryMeta(cat).shortLabel,
        totalUSD: total,
        paidUSD: paid,
        reservedUSD: reserved,
        pct,
        count: items.length,
      };
    });

    return {
      totalMonthlyUSD,
      paidUSD,
      explicitlyReservedUSD,
      pendingTotalUSD,
      liquidityBackedUSD,
      effectiveCoveredUSD,
      uncoveredUSD,
      coveragePercent,
      paidPercent,
      byCategory,
    };
  }, [treasuryCommitments, totalLiquidityUSD, commitmentCategories, activePayrollCommitmentIds]);

  const [settlingPendingId, setSettlingPendingId] = useState<string | null>(null);
  const [showPendingPosList, setShowPendingPosList] = useState(true);

  const pendingPosMovements = useMemo(() => {
    return treasuryMovements
      .filter((mv) => isPendingTreasurySettlement(mv))
      .sort((a, b) =>
        (a.scheduledSettlementAt || a.date || a.createdAt || '').localeCompare(
          b.scheduledSettlementAt || b.date || b.createdAt || ''
        )
      );
  }, [treasuryMovements]);

  const pendingPosTotals = useMemo(() => {
    const totalBs =
      Math.round(
        pendingPosMovements.reduce((sum, mv) => sum + (Number(mv.amountBs) || 0), 0) * 100
      ) / 100;
    const totalUSD =
      Math.round(
        pendingPosMovements.reduce((sum, mv) => sum + (Number(mv.amountUSD) || 0), 0) * 100
      ) / 100;
    const byAccount = new Map<string, { count: number; totalBs: number; totalUSD: number }>();
    pendingPosMovements.forEach((mv) => {
      const prev = byAccount.get(mv.accountId) || { count: 0, totalBs: 0, totalUSD: 0 };
      byAccount.set(mv.accountId, {
        count: prev.count + 1,
        totalBs: Math.round((prev.totalBs + (Number(mv.amountBs) || 0)) * 100) / 100,
        totalUSD: Math.round((prev.totalUSD + (Number(mv.amountUSD) || 0)) * 100) / 100,
      });
    });
    return { totalBs, totalUSD, byAccount };
  }, [pendingPosMovements]);

  const handleSettlePendingNow = async (mv: TreasuryMovement) => {
    if (settlingPendingId) return;
    setSettlingPendingId(mv.id);
    try {
      const ok = await settlePendingTreasuryMovement(mv.id);
      if (ok) {
        showBanner(
          'success',
          `Ingreso de ${formatBs(mv.amountBs)} acreditado en ${mv.accountName}.`
        );
      } else {
        showBanner('info', 'Este movimiento ya fue acreditado en Tesorería.');
      }
    } finally {
      setSettlingPendingId(null);
    }
  };

  // Filtered recent movements (excluye movimientos PENDIENTE de acreditación diferida por Punto de Venta)
  const filteredMovements = useMemo(() => {
    const q = movementSearch.trim().toLowerCase();
    return treasuryMovements.filter((mv) => {
      if (isPendingTreasurySettlement(mv)) {
        return false;
      }
      if (movementTypeFilter !== 'ALL' && mv.type !== movementTypeFilter) {
        return false;
      }
      if (movementAccountFilter !== 'ALL' && mv.accountId !== movementAccountFilter) {
        return false;
      }
      if (q) {
        const text = [
          mv.movementNumber,
          mv.description,
          mv.category,
          mv.accountName,
          mv.reference || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [treasuryMovements, movementTypeFilter, movementAccountFilter, movementSearch]);

  // Handlers
  const openNewAccountModal = (defaultGroup: TreasuryAccountGroup = 'EFECTIVO') => {
    setEditingAccount(null);
    setAccName('');
    setAccGroup(defaultGroup);
    setAccCurrency(
      defaultGroup === 'BANCO_NACIONAL'
        ? 'BS'
        : defaultGroup === 'BILLETERA_DIVISAS'
          ? 'USDT'
          : 'USD'
    );
    setAccNativeBalance('');
    setAccInstitution('');
    setAccNumber('');
    setAccError('');
    setIsAccountModalOpen(true);
  };

  const openEditAccountModal = (account: TreasuryAccount) => {
    setEditingAccount(account);
    setAccName(account.name);
    setAccGroup(account.group);
    setAccCurrency(account.currency);
    setAccNativeBalance(String(account.nativeBalance));
    setAccInstitution(account.institution || '');
    setAccNumber(account.accountNumber || '');
    setAccError('');
    setIsAccountModalOpen(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      setAccError('Ingresa un nombre para la cuenta');
      return;
    }
    const parsedBal = parseFloat(accNativeBalance || '0');
    if (isNaN(parsedBal)) {
      setAccError('El saldo debe ser un número válido');
      return;
    }

    if (editingAccount) {
      updateTreasuryAccount(editingAccount.id, {
        name: accName.trim(),
        group: accGroup,
        currency: accCurrency,
        nativeBalance: parsedBal,
        institution: accInstitution.trim() || undefined,
        accountNumber: accNumber.trim() || undefined,
      });
      showBanner('success', `Cuenta "${accName.trim()}" actualizada correctamente.`);
    } else {
      addTreasuryAccount({
        name: accName.trim(),
        group: accGroup,
        currency: accCurrency,
        nativeBalance: parsedBal,
        institution: accInstitution.trim() || undefined,
        accountNumber: accNumber.trim() || undefined,
      });
      showBanner('success', `Cuenta "${accName.trim()}" agregada a Tesorería.`);
    }
    setIsAccountModalOpen(false);
  };

  const fetchEuroRateInto = async (target: 'form' | 'pay') => {
    if (target === 'form') {
      setIsFetchingEuroRate(true);
      setEuroFetchHint('');
    } else {
      setIsFetchingPayEuroRate(true);
    }
    try {
      const result = await fetchOfficialEuroBcvRate();
      if (result.success && result.rate) {
        const formatted = result.rate.toFixed(2);
        saveCommitmentRatePreference('EURO', result.rate);
        if (target === 'form') {
          setCmtAppliedRate(formatted);
          setEuroFetchHint(`Euro BCV actualizado: Bs. ${formatted}`);
        } else {
          setPayAppliedRate(formatted);
        }
      } else if (target === 'form') {
        setEuroFetchHint('No se pudo consultar automáticamente; ingresa la tasa Euro manualmente.');
      }
    } finally {
      if (target === 'form') {
        setIsFetchingEuroRate(false);
      } else {
        setIsFetchingPayEuroRate(false);
      }
    }
  };

  const handleSelectCmtRateType = (nextRateType: TreasuryCommitmentRateType) => {
    setCmtRateType(nextRateType);
    setEuroFetchHint('');
    if (nextRateType === 'BCV') {
      setCmtAppliedRate(bcvRate.toFixed(2));
      return;
    }
    const saved = getSavedCommitmentRate(nextRateType, bcvRate);
    if (saved) {
      setCmtAppliedRate(saved.toFixed(2));
    } else if (nextRateType === 'EURO') {
      setCmtAppliedRate('');
      void fetchEuroRateInto('form');
    } else {
      setCmtAppliedRate('');
    }
  };

  const handleSelectPayRateType = (nextRateType: TreasuryCommitmentRateType) => {
    setPayRateType(nextRateType);
    if (nextRateType === 'BCV') {
      setPayAppliedRate(bcvRate.toFixed(2));
      return;
    }
    const saved = getSavedCommitmentRate(nextRateType, bcvRate);
    if (saved) {
      setPayAppliedRate(saved.toFixed(2));
    } else if (nextRateType === 'EURO') {
      setPayAppliedRate('');
      void fetchEuroRateInto('pay');
    } else {
      setPayAppliedRate('');
    }
  };

  const pendingWorkerCommitments = useMemo(() => {
    return treasuryCommitments
      .filter(
        (cm) =>
          !cm.isPaid &&
          cm.category !== 'PROVEEDORES' &&
          shouldIncludeCommitmentInPayrollList(cm, activePayrollCommitmentIds)
      )
      .sort((a, b) => {
        if (a.category === 'NOMINA_SUELDOS' && b.category !== 'NOMINA_SUELDOS') return -1;
        if (b.category === 'NOMINA_SUELDOS' && a.category !== 'NOMINA_SUELDOS') return 1;
        return (a.dueDate || '').localeCompare(b.dueDate || '');
      });
  }, [treasuryCommitments, activePayrollCommitmentIds]);

  const openNewCommitmentModal = () => {
    setEditingCommitment(null);
    setCmtTitle('');
    setCmtWorkerName('');
    setCmtCategory('GASTOS_FIJOS');
    setCmtDueDate(todayStr);
    setCmtAmountUSD('');
    setCmtReservedUSD('');
    setCmtPaymentCurrency('EFECTIVO_USD');
    setCmtRateType('BCV');
    setCmtAppliedRate(bcvRate.toFixed(2));
    setEuroFetchHint('');
    setCmtRecurrenceFreq('UNICO');
    setCmtRecurrenceMode('PROGRESIVO');
    setCmtRecurrenceActive(true);
    setCmtPropagateSeries(true);
    const defaultPosAcc = getDefaultBanescoPosAccount(treasuryAccounts);
    setCmtIsAutoPosCharge(false);
    setCmtAutoDeductOnOpen(false);
    setCmtAutoDeductAccountId(defaultPosAcc?.id || '');
    setCmtAutoDeductMode('AUTO_DEDUCT');
    setCmtIsFixedBsAmount(false);
    setCmtFixedAmountBs('');
    setCmtNotes('');
    setCmtError('');
    setShowInlineNewCmtCat(false);
    setInlineNewCmtCatName('');
    setIsCommitmentModalOpen(true);
  };

  const applyAutoPosPreset = (preset: 'DAILY_POSNATIVA' | 'MONTHLY_BANESCO') => {
    const defaultPosAcc = getDefaultBanescoPosAccount(treasuryAccounts);
    setCmtCategory('GASTOS_FIJOS');
    setCmtPaymentCurrency('BS');
    setCmtRateType('BCV');
    setCmtAppliedRate(bcvRate.toFixed(2));
    setCmtIsAutoPosCharge(true);
    setCmtAutoDeductOnOpen(true);
    setCmtAutoDeductAccountId(defaultPosAcc?.id || '');
    setCmtIsFixedBsAmount(false);
    setCmtFixedAmountBs('');
    setCmtRecurrenceActive(true);
    setCmtDueDate(todayStr);
    setCmtError('');
    if (preset === 'DAILY_POSNATIVA') {
      setCmtTitle(DEFAULT_DAILY_POS_TITLE);
      setCmtAmountUSD(String(DEFAULT_DAILY_POS_USD));
      setCmtRecurrenceFreq('DIARIO');
      setCmtRecurrenceMode('PROGRESIVO');
      setCmtAutoDeductMode('AUTO_DEDUCT');
      setCmtNotes('Cargo diario automático mantenimiento POS Banesco');
    } else {
      setCmtTitle(DEFAULT_MONTHLY_POS_TITLE);
      setCmtRecurrenceFreq('MENSUAL');
      setCmtRecurrenceMode('PROGRESIVO');
      setCmtAutoDeductMode('PENDIENTE_CONCILIAR');
      setCmtNotes('Cargo mensual punto de venta Banesco · Verificar estado de cuenta');
    }
  };

  const openReconcileMovementModal = (mv: TreasuryMovement) => {
    setReconcilingCommitment(null);
    setReconcilingMovement(mv);
    setRecActualBs(mv.amountBs ? mv.amountBs.toFixed(2) : '');
    setRecAccountId(mv.accountId);
    setRecDate((mv.date || todayStr).slice(0, 10));
    setRecReference(mv.reference || '');
    setRecNotes('');
    setRecError('');
  };

  const openReconcileCommitmentModal = (cm: TreasuryCommitment) => {
    const defaultAcc =
      treasuryAccounts.find((a) => a.id === cm.autoDeductAccountId && !a.isPersonalAccount) ||
      getDefaultBanescoPosAccount(treasuryAccounts);
    const estBs =
      cm.isFixedBsAmount && Number(cm.fixedAmountBs) > 0
        ? Number(cm.fixedAmountBs)
        : (Number(cm.amountUSD) || 0) * bcvRate;
    setReconcilingMovement(null);
    setReconcilingCommitment(cm);
    setRecActualBs(estBs > 0 ? estBs.toFixed(2) : '');
    setRecAccountId(defaultAcc?.id || '');
    setRecDate(todayStr);
    setRecReference('');
    setRecNotes('');
    setRecError('');
  };

  const handleSaveReconciliation = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedBs = parseFloat(recActualBs.replace(',', '.'));
    if (!parsedBs || isNaN(parsedBs) || parsedBs <= 0) {
      setRecError('Ingresa el monto real en Bs. mayor a 0.');
      return;
    }

    if (reconcilingMovement) {
      const res = reconcileAutoPosMovement(reconcilingMovement.id, parsedBs, {
        date: recDate || reconcilingMovement.date,
        reference: recReference.trim() || undefined,
        notes: recNotes.trim() || undefined,
      });
      if (!res) {
        setRecError('No se pudo conciliar el movimiento.');
        return;
      }
      const diffLabel =
        Math.abs(res.diffBs) < 0.009
          ? 'sin diferencia en saldo'
          : `ajuste neto ${res.diffBs > 0 ? '-' : '+'}${formatBs(Math.abs(res.diffBs))} en ${res.account.name}`;
      showBanner(
        'success',
        `Cargo Auto-POS "${res.movement.description}" conciliado en ${formatBs(res.movement.amountBs)} (${diffLabel}).`
      );
      setReconcilingMovement(null);
      return;
    }

    if (reconcilingCommitment) {
      if (!recAccountId) {
        setRecError('Selecciona la cuenta bancaria de donde se descontará el cargo.');
        return;
      }
      const res = reconcilePendingAutoPosCommitment(
        reconcilingCommitment.id,
        recAccountId,
        parsedBs,
        {
          date: recDate || todayStr,
          reference: recReference.trim() || undefined,
          notes: recNotes.trim() || undefined,
        }
      );
      if (!res) {
        setRecError('No se pudo registrar y conciliar el cargo.');
        return;
      }
      showBanner(
        'success',
        `Cargo Auto-POS "${res.commitment.title}" registrado y conciliado por ${formatBs(res.movement.amountBs)} en ${res.account.name}.`
      );
      setReconcilingCommitment(null);
    }
  };

  const openEditCommitmentModal = (cm: TreasuryCommitment) => {
    const currency: TreasuryCommitmentPaymentCurrency = cm.paymentCurrency || 'EFECTIVO_USD';
    const rateType: TreasuryCommitmentRateType = cm.exchangeRateType || 'BCV';
    const initialRate =
      currency === 'BS'
        ? getEffectiveCommitmentBsRate(cm, bcvRate)
        : bcvRate;
    const existingFreq: TreasuryCommitmentRecurrence =
      cm.recurrenceFrequency || (cm.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
    const defaultPosAcc = getDefaultBanescoPosAccount(treasuryAccounts);

    setEditingCommitment(cm);
    setCmtTitle(cm.title);
    setCmtWorkerName(cm.workerName || '');
    setCmtCategory(cm.category);
    setCmtDueDate(cm.dueDate);
    setCmtAmountUSD(String(cm.amountUSD));
    setCmtReservedUSD(String(cm.reservedUSD || 0));
    setCmtPaymentCurrency(currency);
    setCmtRateType(rateType);
    setCmtAppliedRate(initialRate ? initialRate.toFixed(2) : '');
    setEuroFetchHint('');
    setCmtRecurrenceFreq(existingFreq);
    setCmtRecurrenceMode(cm.recurrenceMode || 'PROGRESIVO');
    setCmtRecurrenceActive(cm.recurrenceActive !== false);
    setCmtPropagateSeries(true);
    setCmtIsAutoPosCharge(Boolean(cm.isAutoPosCharge));
    setCmtAutoDeductOnOpen(Boolean(cm.autoDeductOnOpen));
    setCmtAutoDeductAccountId(cm.autoDeductAccountId || defaultPosAcc?.id || '');
    setCmtAutoDeductMode(cm.autoDeductMode || 'AUTO_DEDUCT');
    setCmtIsFixedBsAmount(Boolean(cm.isFixedBsAmount));
    setCmtFixedAmountBs(cm.fixedAmountBs ? String(cm.fixedAmountBs) : '');
    setCmtNotes(cm.notes || '');
    setCmtError('');
    setShowInlineNewCmtCat(false);
    setInlineNewCmtCatName('');
    setIsCommitmentModalOpen(true);
  };

  const handleInlineAddCommitmentCategory = () => {
    const trimmed = inlineNewCmtCatName.trim();
    if (!trimmed) return;
    const res = addCommitmentCategory(trimmed);
    setCmtCategory(res.id);
    setInlineNewCmtCatName('');
    setShowInlineNewCmtCat(false);
    showBanner(
      'success',
      res.added
        ? `Categoría de pago planificado "${res.label}" agregada.`
        : `Categoría "${res.label}" seleccionada.`
    );
  };

  const handleSaveCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmtTitle.trim()) {
      setCmtError('Ingresa el concepto o descripción del compromiso');
      return;
    }
    let finalRateType: TreasuryCommitmentRateType | undefined;
    let finalAppliedRate: number | undefined;

    if (cmtPaymentCurrency === 'BS') {
      const parsedRate = parseFloat(cmtAppliedRate);
      if (!parsedRate || isNaN(parsedRate) || parsedRate <= 0) {
        setCmtError(`Ingresa una tasa válida para ${COMMITMENT_RATE_META[cmtRateType].label}`);
        return;
      }
      finalRateType = cmtRateType;
      finalAppliedRate = Math.round(parsedRate * 100) / 100;
      saveCommitmentRatePreference(cmtRateType, finalAppliedRate);
    }

    const useFixedBs = cmtPaymentCurrency === 'BS' && cmtIsFixedBsAmount;
    const parsedFixedBs = useFixedBs ? parseFloat(cmtFixedAmountBs.replace(',', '.')) : NaN;
    if (useFixedBs && (!parsedFixedBs || isNaN(parsedFixedBs) || parsedFixedBs <= 0)) {
      setCmtError('Ingresa un monto fijo válido en Bs. mayor a 0.');
      return;
    }

    const amount = useFixedBs && finalAppliedRate
      ? Math.round((parsedFixedBs / finalAppliedRate) * 100) / 100
      : parseFloat(cmtAmountUSD);
    if (!amount || isNaN(amount) || amount <= 0) {
      setCmtError('Ingresa un monto válido en USD mayor a 0');
      return;
    }

    const reserved = parseFloat(cmtReservedUSD || '0');
    const cleanReserved = isNaN(reserved) ? 0 : Math.min(amount, Math.max(0, reserved));
    const cleanWorkerName =
      cmtCategory === 'PROVEEDORES' ? undefined : cmtWorkerName.trim() || undefined;
    const isRecurring = cmtRecurrenceFreq !== 'UNICO';
    const dayOfWeek =
      cmtRecurrenceFreq === 'SEMANAL' ? getDayOfWeekYMD(cmtDueDate) : undefined;
    const selectedAutoAccount = cmtAutoDeductAccountId
      ? treasuryAccounts.find((a) => a.id === cmtAutoDeductAccountId)
      : undefined;
    const autoFields = {
      isAutoPosCharge: cmtIsAutoPosCharge || (cmtAutoDeductOnOpen && (cmtRecurrenceFreq === 'DIARIO' || cmtRecurrenceFreq === 'MENSUAL')),
      autoDeductOnOpen: isRecurring && (cmtRecurrenceFreq === 'DIARIO' || cmtRecurrenceFreq === 'MENSUAL') ? cmtAutoDeductOnOpen : false,
      autoDeductAccountId: cmtAutoDeductOnOpen ? selectedAutoAccount?.id || cmtAutoDeductAccountId || undefined : undefined,
      autoDeductAccountName: cmtAutoDeductOnOpen ? selectedAutoAccount?.name || undefined : undefined,
      autoDeductMode: cmtAutoDeductOnOpen ? cmtAutoDeductMode : undefined,
      isFixedBsAmount: useFixedBs || undefined,
      fixedAmountBs: useFixedBs ? Math.round(parsedFixedBs * 100) / 100 : undefined,
    };

    const duplicate = findDuplicateTreasuryCommitment(
      {
        title: cmtTitle.trim(),
        workerName: cleanWorkerName,
        category: cmtCategory,
        dueDate: cmtDueDate,
        linkedPurchaseOrderId: editingCommitment?.linkedPurchaseOrderId,
        recurrenceFrequency: cmtRecurrenceFreq,
        isRecurringMonthly: cmtRecurrenceFreq === 'MENSUAL',
      },
      editingCommitment?.id
    );
    if (duplicate) {
      setCmtError(
        `Ya existe un compromiso pendiente equivalente: "${duplicate.title}"${
          duplicate.workerName ? ` (${duplicate.workerName})` : ''
        } · Vence: ${duplicate.dueDate} · ${formatUSD(duplicate.amountUSD)}. Edita el existente en lugar de duplicarlo.`
      );
      return;
    }

    if (editingCommitment) {
      updateTreasuryCommitment(
        editingCommitment.id,
        {
          title: cmtTitle.trim(),
          workerName: cleanWorkerName,
          category: cmtCategory,
          dueDate: cmtDueDate,
          amountUSD: amount,
          reservedUSD: cleanReserved,
          paymentCurrency: cmtPaymentCurrency,
          exchangeRateType: finalRateType,
          appliedExchangeRate: finalAppliedRate,
          recurrenceFrequency: cmtRecurrenceFreq,
          recurrenceMode: isRecurring ? cmtRecurrenceMode : undefined,
          recurrenceDayOfWeek: dayOfWeek,
          recurrenceActive: isRecurring ? cmtRecurrenceActive : false,
          ...autoFields,
          notes: cmtNotes.trim() || undefined,
        },
        {
          propagateToFuturePending:
            Boolean(editingCommitment.recurrenceGroupId) &&
            isRecurring &&
            cmtRecurrenceActive &&
            cmtPropagateSeries,
        }
      );
      showBanner(
        'success',
        `Compromiso "${cmtTitle.trim()}" actualizado${
          editingCommitment.recurrenceGroupId &&
          isRecurring &&
          cmtRecurrenceActive &&
          cmtPropagateSeries
            ? ' (incluyendo próximos pagos pendientes de la serie).'
            : '.'
        }`
      );
    } else {
      addTreasuryCommitment({
        title: cmtTitle.trim(),
        workerName: cleanWorkerName,
        category: cmtCategory,
        dueDate: cmtDueDate,
        amountUSD: amount,
        reservedUSD: cleanReserved,
        paymentCurrency: cmtPaymentCurrency,
        exchangeRateType: finalRateType,
        appliedExchangeRate: finalAppliedRate,
        recurrenceFrequency: cmtRecurrenceFreq,
        recurrenceMode: isRecurring ? cmtRecurrenceMode : undefined,
        recurrenceDayOfWeek: dayOfWeek,
        recurrenceActive: isRecurring ? true : undefined,
        ...autoFields,
        notes: cmtNotes.trim() || undefined,
      });
      const freqFeedback =
        cmtRecurrenceFreq === 'DIARIO'
          ? cmtAutoDeductOnOpen
            ? ' · Cargo diario Auto-POS activado (sin duplicar).'
            : ' · Programado automáticamente cada día.'
          : cmtRecurrenceFreq === 'SEMANAL'
            ? cmtRecurrenceMode === 'MES_COMPLETO'
              ? ' · Se agregaron automáticamente todas sus fechas semanales de este mes.'
              : ' · Aparecerá automáticamente cada semana según su fecha de pago.'
            : cmtRecurrenceFreq === 'QUINCENAL'
              ? ' · Programado automáticamente cada 14 días.'
              : cmtRecurrenceFreq === 'MENSUAL'
                ? cmtAutoDeductOnOpen
                  ? cmtAutoDeductMode === 'PENDIENTE_CONCILIAR'
                    ? ' · Mensual programado como Pendiente de conciliar al corte.'
                    : ' · Cargo mensual Auto-POS activado al día de corte.'
                  : ' · Programado automáticamente cada mes.'
                : '';
      showBanner('success', `Compromiso "${cmtTitle.trim()}" programado.${freqFeedback}`);
    }
    setIsCommitmentModalOpen(false);
  };

  const openPayCommitmentModal = (cm: TreasuryCommitment) => {
    const accounts =
      treasuryAccounts.length === 0 ? initializeDefaultTreasuryAccounts() : treasuryAccounts;

    let preferredAccount: TreasuryAccount | undefined;
    if (cm.paymentCurrency === 'BS') {
      preferredAccount =
        accounts.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
        accounts.find((a) => a.currency === 'BS');
    } else {
      preferredAccount =
        accounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO') ||
        accounts.find((a) => a.currency === 'USD');
    }

    const rateType: TreasuryCommitmentRateType = cm.exchangeRateType || 'BCV';
    const effectiveRate =
      cm.paymentCurrency === 'BS' ? getEffectiveCommitmentBsRate(cm, bcvRate) : bcvRate;

    setPayAccountId(preferredAccount?.id || accounts[0]?.id || '');
    setPayingCommitment(cm);
    setPayDate(todayStr);
    setPayReference('');
    setPaySyncExpense(cm.category !== 'PROVEEDORES');
    setPayRateType(rateType);
    setPayAppliedRate(effectiveRate.toFixed(2));
    setPayError('');
  };

  const handleConfirmPayCommitment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCommitment) return;
    if (!payAccountId) {
      setPayError('Selecciona la cuenta desde la cual se realizará el pago');
      return;
    }

    const isBsCommitment = payingCommitment.paymentCurrency === 'BS';
    let confirmedRate: number | undefined;
    let confirmedRateType: TreasuryCommitmentRateType | undefined;

    if (isBsCommitment) {
      const parsedRate = parseFloat(payAppliedRate);
      if (!parsedRate || isNaN(parsedRate) || parsedRate <= 0) {
        setPayError(`Ingresa una tasa válida para ${COMMITMENT_RATE_META[payRateType].label}`);
        return;
      }
      confirmedRate = Math.round(parsedRate * 100) / 100;
      confirmedRateType = payRateType;
      saveCommitmentRatePreference(payRateType, confirmedRate);
    }

    const result = markCommitmentPaidFromAccount(payingCommitment.id, payAccountId, {
      paymentDate: payDate,
      reference: payReference.trim() || undefined,
      syncToExpense: paySyncExpense,
      appliedExchangeRate: confirmedRate,
      exchangeRateType: confirmedRateType,
    });
    if (result) {
      const paidSummary =
        isBsCommitment && confirmedRate && confirmedRateType
          ? `${formatBs(payingCommitment.amountUSD * confirmedRate)} (${COMMITMENT_RATE_META[confirmedRateType].label}: ${confirmedRate.toFixed(2)})`
          : formatUSD(payingCommitment.amountUSD);
      const nextScheduled =
        result.generatedNextCommitments && result.generatedNextCommitments.length > 0
          ? ` · Próximo pago programado automáticamente: ${formatShortSpanishDate(
              result.generatedNextCommitments[0].dueDate
            )} (${result.generatedNextCommitments[0].dueDate}).`
          : '';
      showBanner(
        'success',
        `Pago de ${paidSummary} descontado de "${result.account.name}".${nextScheduled}`
      );
      setPayingCommitment(null);
    } else {
      setPayError('No se pudo procesar el pago. Verifica la cuenta seleccionada.');
    }
  };

  const prepareUsdtPurchaseDefaults = (
    accountsList: TreasuryAccount[],
    preferredTargetAccountId?: string,
    prefillUsdtAmount?: string
  ) => {
    const walletCandidates = accountsList.filter(
      (a) => a.group === 'BILLETERA_DIVISAS' || a.currency === 'USDT'
    );
    const chosenTarget =
      (preferredTargetAccountId &&
        accountsList.find((a) => a.id === preferredTargetAccountId)) ||
      walletCandidates.find((a) => a.currency === 'USDT') ||
      walletCandidates[0] ||
      null;

    const sourceCandidates = accountsList.filter((a) => a.id !== chosenTarget?.id);
    const chosenSource =
      sourceCandidates.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
      sourceCandidates.find((a) => a.currency === 'BS') ||
      sourceCandidates[0] ||
      null;

    setUsdtTargetAccountId(chosenTarget?.id || '');
    setUsdtSourceAccountId(chosenSource?.id || '');
    setUsdtSpentBsInput('');
    setUsdtPurchasedInput(prefillUsdtAmount ?? '');
    setUsdtDate(todayStr);
    setUsdtReference('');
    setUsdtNotes('');
  };

  const openUsdtPurchaseModal = (
    preferredTargetAccountId?: string,
    prefillUsdtAmount?: string
  ) => {
    let accounts = treasuryAccounts;
    if (accounts.length === 0) {
      accounts = initializeDefaultTreasuryAccounts();
    }
    prepareUsdtPurchaseDefaults(accounts, preferredTargetAccountId, prefillUsdtAmount);
    setMovType('COMPRA_USDT');
    setMovError('');
    setShowInlineNewMovCat(false);
    setInlineNewMovCatName('');
    setIsMovementModalOpen(true);
  };

  const prepareUsdtSaleDefaults = (
    accountsList: TreasuryAccount[],
    preferredSourceAccountId?: string,
    prefillUsdtAmount?: string
  ) => {
    const walletCandidates = accountsList.filter(
      (a) => a.group === 'BILLETERA_DIVISAS' || a.currency === 'USDT'
    );
    const chosenSource =
      (preferredSourceAccountId &&
        accountsList.find((a) => a.id === preferredSourceAccountId)) ||
      walletCandidates.find((a) => a.currency === 'USDT') ||
      walletCandidates[0] ||
      null;

    const targetCandidates = accountsList.filter((a) => a.id !== chosenSource?.id);
    const chosenTarget =
      targetCandidates.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
      targetCandidates.find((a) => a.currency === 'BS') ||
      targetCandidates[0] ||
      null;

    setUsdtSaleSourceAccountId(chosenSource?.id || '');
    setUsdtSaleTargetAccountId(chosenTarget?.id || '');
    setUsdtSoldInput(prefillUsdtAmount ?? '');
    setUsdtReceivedInput('');
    setUsdtSaleDate(todayStr);
    setUsdtSaleReference('');
    setUsdtSaleNotes('');
  };

  const openUsdtSaleModal = (
    preferredSourceAccountId?: string,
    prefillUsdtAmount?: string
  ) => {
    let accounts = treasuryAccounts;
    if (accounts.length === 0) {
      accounts = initializeDefaultTreasuryAccounts();
    }
    prepareUsdtSaleDefaults(accounts, preferredSourceAccountId, prefillUsdtAmount);
    setMovType('VENTA_USDT');
    setMovError('');
    setShowInlineNewMovCat(false);
    setInlineNewMovCatName('');
    setIsMovementModalOpen(true);
  };

  const handleQuickCreateBinanceWallet = () => {
    const created = addTreasuryAccount({
      name: 'Binance USDT',
      group: 'BILLETERA_DIVISAS',
      currency: 'USDT',
      nativeBalance: 0,
      institution: 'Binance',
      notes: 'Billetera digital USDT',
    });
    setUsdtTargetAccountId(created.id);
    setUsdtSaleSourceAccountId(created.id);
    if (usdtSourceAccountId === created.id) {
      const altSource = treasuryAccounts.find((a) => a.id !== created.id);
      setUsdtSourceAccountId(altSource?.id || '');
    }
    if (usdtSaleTargetAccountId === created.id) {
      const altTarget = treasuryAccounts.find((a) => a.id !== created.id);
      setUsdtSaleTargetAccountId(altTarget?.id || '');
    }
    showBanner('success', `Billetera "${created.name}" creada y seleccionada.`);
  };

  const prepareCashUsdPurchaseDefaults = (
    accountsList: TreasuryAccount[],
    preferredTargetAccountId?: string,
    prefillUsdAmount?: string
  ) => {
    const cashUsdCandidates = accountsList.filter(
      (a) => a.group === 'EFECTIVO' && a.currency === 'USD'
    );
    const chosenTarget =
      (preferredTargetAccountId &&
        accountsList.find((a) => a.id === preferredTargetAccountId)) ||
      cashUsdCandidates[0] ||
      accountsList.find((a) => a.group === 'EFECTIVO') ||
      null;

    const sourceCandidates = accountsList.filter((a) => a.id !== chosenTarget?.id);
    const chosenSource =
      sourceCandidates.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
      sourceCandidates.find((a) => a.currency === 'BS') ||
      sourceCandidates.find((a) => a.currency === 'USDT') ||
      sourceCandidates[0] ||
      null;

    setCashUsdTargetAccountId(chosenTarget?.id || '');
    setCashUsdSourceAccountId(chosenSource?.id || '');
    setCashUsdPurchasedInput(prefillUsdAmount ?? '');
    setCashUsdSpentInput('');
    setCashUsdDate(todayStr);
    setCashUsdPaymentChannel('TRANSFERENCIA_MISMO_BANCO');
    setCashUsdIncludeCommission(false);
    setCashUsdCommissionMode('PERCENT');
    setCashUsdCommissionInput('0.3');
    setCashUsdReference('');
    setCashUsdNotes('');
    setCashUsdError('');
  };

  const openCashUsdPurchaseModal = (
    preferredTargetAccountId?: string,
    prefillUsdAmount?: string
  ) => {
    let accounts = treasuryAccounts;
    if (accounts.length === 0) {
      accounts = initializeDefaultTreasuryAccounts();
    }
    prepareCashUsdPurchaseDefaults(accounts, preferredTargetAccountId, prefillUsdAmount);
    setIsCashUsdModalOpen(true);
  };

  const handleQuickCreateCashUsdAccount = () => {
    const created = addTreasuryAccount({
      name: 'Caja Efectivo USD ($)',
      group: 'EFECTIVO',
      currency: 'USD',
      nativeBalance: 0,
      notes: 'Caja física de dólares en efectivo',
    });
    setCashUsdTargetAccountId(created.id);
    if (cashUsdSourceAccountId === created.id) {
      const altSource = treasuryAccounts.find((a) => a.id !== created.id);
      setCashUsdSourceAccountId(altSource?.id || '');
    }
    showBanner('success', `Cuenta "${created.name}" creada y seleccionada.`);
  };

  const handleSaveCashUsdPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setCashUsdError('');

    if (!cashUsdTargetAccountId) {
      setCashUsdError('Selecciona la caja de efectivo USD donde ingresarán los dólares comprados');
      return;
    }
    if (!cashUsdSourceAccountId) {
      setCashUsdError('Selecciona la cuenta de tesorería de donde salió el dinero para la compra');
      return;
    }
    if (cashUsdTargetAccountId === cashUsdSourceAccountId) {
      setCashUsdError('La cuenta de origen y la caja de efectivo USD destino deben ser diferentes');
      return;
    }

    const sourceAcc = treasuryAccounts.find((a) => a.id === cashUsdSourceAccountId);
    const spentCurrency: 'BS' | 'USD' | 'USDT' = sourceAcc?.currency || 'BS';

    const spentVal = parseFloat(cashUsdSpentInput);
    if (!spentVal || isNaN(spentVal) || spentVal <= 0) {
      setCashUsdError(
        spentCurrency === 'BS'
          ? 'Ingresa cuántos Bolívares pagaste por la compra (mayor a 0)'
          : spentCurrency === 'USDT'
            ? 'Ingresa cuántos USDT gastaste por la compra (mayor a 0)'
            : 'Ingresa el monto pagado desde la cuenta origen (mayor a 0)'
      );
      return;
    }

    const purchasedUsdVal = parseFloat(cashUsdPurchasedInput);
    if (!purchasedUsdVal || isNaN(purchasedUsdVal) || purchasedUsdVal <= 0) {
      setCashUsdError('Ingresa cuántos Dólares en efectivo ($) compraste (mayor a 0)');
      return;
    }

    const shouldApplyChannel = spentCurrency === 'BS';
    const rawCommissionInput = parseFloat(cashUsdCommissionInput || '0');
    let resolvedCommission = 0;
    if (
      shouldApplyChannel &&
      cashUsdPaymentChannel === 'PAGO_MOVIL' &&
      cashUsdIncludeCommission &&
      !isNaN(rawCommissionInput) &&
      rawCommissionInput > 0
    ) {
      resolvedCommission =
        cashUsdCommissionMode === 'PERCENT'
          ? Math.round(spentVal * (rawCommissionInput / 100) * 100) / 100
          : Math.round(rawCommissionInput * 100) / 100;
    }

    const res = recordCashUsdPurchase({
      date: cashUsdDate || todayStr,
      sourceAccountId: cashUsdSourceAccountId,
      targetAccountId: cashUsdTargetAccountId,
      spentAmount: spentVal,
      spentCurrency,
      purchasedUsd: purchasedUsdVal,
      paymentChannel: shouldApplyChannel ? cashUsdPaymentChannel : undefined,
      commissionAmount: resolvedCommission,
      bcvRate,
      reference: cashUsdReference.trim() || undefined,
      notes: cashUsdNotes.trim() || undefined,
    });

    if (res) {
      setQuickCashUsdCardInput('');
      const spentFormatted = formatNativeBalance(res.spentCurrency, spentVal);
      const commissionText =
        res.commissionAmount > 0
          ? ` + comisión bancaria ${formatNativeBalance(res.spentCurrency, res.commissionAmount)} (Total debitado: ${formatNativeBalance(res.spentCurrency, res.totalSourceDeducted)})`
          : '';
      const rateSuffix =
        res.spentCurrency === 'BS' && res.effectiveRate > 0
          ? ` (Tasa: Bs. ${res.effectiveRate.toLocaleString('es-VE', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}/$)`
          : '';
      showBanner(
        'success',
        `Compra de ${formatUSD(purchasedUsdVal)} en efectivo acreditada en ${res.targetAccount.name} · Descontado ${spentFormatted}${commissionText} de ${res.sourceAccount.name}${rateSuffix}.`
      );
      setIsCashUsdModalOpen(false);
    } else {
      setCashUsdError('No se pudo registrar la compra de dólares en efectivo. Verifica cuentas y montos.');
    }
  };

  const openMovementModal = (
    defaultType: 'INGRESO' | 'GASTO' | 'COMPRA_USDT' | 'VENTA_USDT' = 'GASTO'
  ) => {
    let accounts = treasuryAccounts;
    if (accounts.length === 0) {
      accounts = initializeDefaultTreasuryAccounts();
    }
    const firstAcc = accounts[0];
    setMovType(defaultType);
    setMovAccountId(firstAcc?.id || '');
    setMovInputCurrency(firstAcc?.currency || 'USD');
    const inferredKey:
      | 'PAGO_MOVIL'
      | 'TRANSFERENCIA'
      | 'TARJETA'
      | 'EFECTIVO_USD'
      | 'EFECTIVO_BS'
      | 'USDT' = !firstAcc
      ? 'EFECTIVO_USD'
      : firstAcc.currency === 'USDT' || firstAcc.group === 'BILLETERA_DIVISAS'
        ? 'USDT'
        : firstAcc.currency === 'BS' && firstAcc.group === 'EFECTIVO'
          ? 'EFECTIVO_BS'
          : firstAcc.currency === 'BS'
            ? 'PAGO_MOVIL'
            : 'EFECTIVO_USD';
    setMovPaymentKey(inferredKey);
    setMovIncludeBankCommission(true);
    setMovBankCommissionMode('PERCENT');
    setMovBankCommissionInput('0.3');
    setMovDate(todayStr);
    setMovCategory(
      defaultType === 'INGRESO'
        ? incomeCategories[0] || 'Ingreso de Ventas / Caja'
        : expenseCategories[0] || 'Servicios Básicos'
    );
    setMovDescription('');
    setMovBeneficiary('');
    setMovAmountInput('');
    setMovReference('');
    setMovSyncExpense(defaultType === 'GASTO');
    setMovIsSalaryAdvance(false);
    setMovLinkedCommitmentId('');
    setMovCreditPersonalAccountId('');
    prepareUsdtPurchaseDefaults(accounts);
    prepareUsdtSaleDefaults(accounts);
    setMovError('');
    setShowInlineNewMovCat(false);
    setInlineNewMovCatName('');
    setIsMovementModalOpen(true);
  };

  const handleInlineAddMovementCategory = () => {
    const trimmed = inlineNewMovCatName.trim();
    if (!trimmed) return;
    if (movType === 'INGRESO') {
      const res = addIncomeCategory(trimmed);
      setMovCategory(res.category);
      showBanner(
        'success',
        res.added
          ? `Categoría de ingreso/registro "${res.category}" agregada.`
          : `Categoría "${res.category}" seleccionada.`
      );
    } else {
      const res = addExpenseCategory(trimmed);
      setMovCategory(res.category);
      showBanner(
        'success',
        res.added
          ? `Categoría de gasto "${res.category}" agregada.`
          : `Categoría "${res.category}" seleccionada.`
      );
    }
    setInlineNewMovCatName('');
    setShowInlineNewMovCat(false);
  };

  const handleAddCategoryFromManager = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatManagerInput.trim();
    if (!trimmed) return;

    if (catManagerTab === 'GASTO') {
      const res = addExpenseCategory(trimmed);
      setCatManagerFeedback(
        res.added
          ? `Categoría de gasto "${res.category}" creada correctamente.`
          : `La categoría de gasto "${res.category}" ya existía.`
      );
    } else if (catManagerTab === 'INGRESO') {
      const res = addIncomeCategory(trimmed);
      setCatManagerFeedback(
        res.added
          ? `Categoría de ingreso/registro "${res.category}" creada correctamente.`
          : `La categoría de ingreso/registro "${res.category}" ya existía.`
      );
    } else {
      const res = addCommitmentCategory(trimmed);
      setCatManagerFeedback(
        res.added
          ? `Categoría de pago planificado "${res.label}" creada correctamente.`
          : `La categoría "${res.label}" ya existía.`
      );
    }
    setNewCatManagerInput('');
    setTimeout(() => setCatManagerFeedback(null), 3500);
  };

  const openValeModalForCommitment = (cm: TreasuryCommitment) => {
    let accounts = treasuryAccounts;
    if (accounts.length === 0) {
      accounts = initializeDefaultTreasuryAccounts();
    }
    const preferredAccount =
      cm.paymentCurrency === 'BS'
        ? accounts.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
          accounts.find((a) => a.currency === 'BS') ||
          accounts[0]
        : accounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO') ||
          accounts.find((a) => a.currency === 'USD') ||
          accounts[0];

    const workerLabel = cm.workerName?.trim() || cm.title;
    const valeCategory =
      expenseCategories.find((cat) => cat.toLowerCase().includes('vale')) ||
      'Vales / Adelantos de Sueldo';

    setMovType('GASTO');
    setMovAccountId(preferredAccount?.id || '');
    setMovInputCurrency(preferredAccount?.currency || 'USD');
    setMovDate(todayStr);
    setMovCategory(valeCategory);
    setMovDescription(`Vale / adelanto de sueldo - ${workerLabel}`);
    setMovBeneficiary(workerLabel);
    setMovAmountInput('');
    setMovReference('');
    setMovSyncExpense(true);
    setMovIsSalaryAdvance(true);
    setMovLinkedCommitmentId(cm.id);
    setMovCreditPersonalAccountId('');
    setMovError('');
    setIsMovementModalOpen(true);
  };

  const handleSelectMovSalaryCommitment = (commitmentId: string) => {
    setMovLinkedCommitmentId(commitmentId);
    if (movError) setMovError('');
    const cm = treasuryCommitments.find((c) => c.id === commitmentId);
    if (!cm) return;
    const workerLabel = cm.workerName?.trim() || cm.title;
    if (!movBeneficiary.trim()) {
      setMovBeneficiary(workerLabel);
    }
    if (!movDescription.trim()) {
      setMovDescription(`Vale / adelanto de sueldo - ${workerLabel}`);
    }
  };

  const handleSelectMovPaymentMethod = (
    key: 'PAGO_MOVIL' | 'TRANSFERENCIA' | 'TARJETA' | 'EFECTIVO_USD' | 'EFECTIVO_BS' | 'USDT'
  ) => {
    setMovPaymentKey(key);
    if (key === 'PAGO_MOVIL') {
      setMovIncludeBankCommission(true);
      if (!movBankCommissionInput) {
        setMovBankCommissionMode('PERCENT');
        setMovBankCommissionInput('0.3');
      }
    }
    if (treasuryAccounts.length === 0) return;
    let suggested: TreasuryAccount | undefined;
    if (key === 'PAGO_MOVIL' || key === 'TRANSFERENCIA' || key === 'TARJETA') {
      suggested =
        treasuryAccounts.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
        treasuryAccounts.find((a) => a.currency === 'BS');
      setMovInputCurrency('BS');
    } else if (key === 'EFECTIVO_USD') {
      suggested =
        treasuryAccounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO') ||
        treasuryAccounts.find((a) => a.currency === 'USD');
      setMovInputCurrency('USD');
    } else if (key === 'EFECTIVO_BS') {
      suggested =
        treasuryAccounts.find((a) => a.currency === 'BS' && a.group === 'EFECTIVO') ||
        treasuryAccounts.find((a) => a.currency === 'BS');
      setMovInputCurrency('BS');
    } else {
      suggested =
        treasuryAccounts.find((a) => a.currency === 'USDT') ||
        treasuryAccounts.find((a) => a.group === 'BILLETERA_DIVISAS') ||
        treasuryAccounts.find((a) => a.currency === 'USD');
      setMovInputCurrency('USDT');
    }
    if (suggested) {
      setMovAccountId(suggested.id);
    }
  };

  const handleMovementAccountChange = (newAccId: string) => {
    setMovAccountId(newAccId);
    const acc = treasuryAccounts.find((a) => a.id === newAccId);
    if (acc) {
      setMovInputCurrency(acc.currency);
      if (movType === 'GASTO') {
        if (acc.currency === 'BS' && acc.group === 'EFECTIVO') {
          setMovPaymentKey('EFECTIVO_BS');
        } else if (
          acc.currency === 'BS' &&
          movPaymentKey !== 'PAGO_MOVIL' &&
          movPaymentKey !== 'TRANSFERENCIA' &&
          movPaymentKey !== 'TARJETA'
        ) {
          setMovPaymentKey('PAGO_MOVIL');
        } else if (acc.currency === 'USDT' || acc.group === 'BILLETERA_DIVISAS') {
          setMovPaymentKey('USDT');
        } else if (acc.currency === 'USD') {
          setMovPaymentKey('EFECTIVO_USD');
        }
      }
    }
  };

  const handleSaveMovement = (e: React.FormEvent) => {
    e.preventDefault();

    if (movType === 'COMPRA_USDT') {
      if (!usdtTargetAccountId) {
        setMovError('Selecciona la billetera USDT / Divisas donde ingresarán los USDT');
        return;
      }
      if (!usdtSourceAccountId) {
        setMovError('Selecciona la cuenta de tesorería de donde gastaste el dinero');
        return;
      }
      if (usdtTargetAccountId === usdtSourceAccountId) {
        setMovError('La cuenta de donde salió el dinero y la billetera USDT deben ser diferentes');
        return;
      }
      const spentBsVal = parseFloat(usdtSpentBsInput);
      if (!spentBsVal || isNaN(spentBsVal) || spentBsVal <= 0) {
        setMovError('Ingresa cuántos Bolívares gastaste (mayor a 0)');
        return;
      }
      const purchasedUsdtVal = parseFloat(usdtPurchasedInput);
      if (!purchasedUsdtVal || isNaN(purchasedUsdtVal) || purchasedUsdtVal <= 0) {
        setMovError('Ingresa cuántos USDT compraste (mayor a 0)');
        return;
      }

      const res = recordUsdtPurchase({
        date: usdtDate || todayStr,
        sourceAccountId: usdtSourceAccountId,
        targetAccountId: usdtTargetAccountId,
        spentBs: spentBsVal,
        purchasedUsdt: purchasedUsdtVal,
        bcvRate,
        reference: usdtReference.trim() || undefined,
        notes: usdtNotes.trim() || undefined,
      });

      if (res) {
        setQuickUsdtCardInput('');
        showBanner(
          'success',
          `Ingreso de ${purchasedUsdtVal.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} USDT en ${res.targetAccount.name} · Descontado ${formatBs(spentBsVal)} de ${res.sourceAccount.name} (Tasa: Bs. ${res.effectiveUsdtRate.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}/USDT).`
        );
        setIsMovementModalOpen(false);
      } else {
        setMovError('No se pudo registrar el ingreso de USDT. Verifica las cuentas y montos.');
      }
      return;
    }

    if (movType === 'VENTA_USDT') {
      if (!usdtSaleSourceAccountId) {
        setMovError('Selecciona la billetera Binance / USDT de donde vendiste los USDT');
        return;
      }
      if (!usdtSaleTargetAccountId) {
        setMovError('Selecciona la cuenta de tesorería a la que cayó el dinero');
        return;
      }
      if (usdtSaleSourceAccountId === usdtSaleTargetAccountId) {
        setMovError('La billetera USDT y la cuenta destino deben ser diferentes');
        return;
      }
      const soldUsdtVal = parseFloat(usdtSoldInput);
      if (!soldUsdtVal || isNaN(soldUsdtVal) || soldUsdtVal <= 0) {
        setMovError('Ingresa cuántos USDT vendiste (mayor a 0)');
        return;
      }
      const receivedVal = parseFloat(usdtReceivedInput);
      const targetAcc = treasuryAccounts.find((a) => a.id === usdtSaleTargetAccountId);
      const receivedCurrency: 'BS' | 'USD' = targetAcc?.currency === 'BS' ? 'BS' : 'USD';
      if (!receivedVal || isNaN(receivedVal) || receivedVal <= 0) {
        setMovError(
          receivedCurrency === 'BS'
            ? 'Ingresa cuántos Bolívares cayeron en la cuenta (mayor a 0)'
            : 'Ingresa el monto en Dólares que cayó en la cuenta (mayor a 0)'
        );
        return;
      }

      const res = recordUsdtSale({
        date: usdtSaleDate || todayStr,
        sourceAccountId: usdtSaleSourceAccountId,
        targetAccountId: usdtSaleTargetAccountId,
        soldUsdt: soldUsdtVal,
        receivedAmount: receivedVal,
        receivedCurrency,
        bcvRate,
        reference: usdtSaleReference.trim() || undefined,
        notes: usdtSaleNotes.trim() || undefined,
      });

      if (res) {
        setQuickUsdtCardInput('');
        const receivedFormatted =
          res.receivedCurrency === 'BS' ? formatBs(receivedVal) : formatUSD(receivedVal);
        const rateText =
          res.effectiveUsdtRate > 0
            ? ` (Tasa: Bs. ${res.effectiveUsdtRate.toLocaleString('es-VE', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}/USDT)`
            : '';
        showBanner(
          'success',
          `Venta de ${soldUsdtVal.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} USDT desde ${res.sourceAccount.name} · Ingresó ${receivedFormatted} en ${res.targetAccount.name}${rateText}.`
        );
        setIsMovementModalOpen(false);
      } else {
        setMovError('No se pudo registrar la venta de USDT. Verifica las cuentas y montos.');
      }
      return;
    }

    if (!movAccountId) {
      setMovError('Selecciona una cuenta afectada');
      return;
    }
    if (!movDescription.trim()) {
      setMovError('Ingresa la descripción del movimiento');
      return;
    }
    const amount = parseFloat(movAmountInput);
    if (!amount || isNaN(amount) || amount <= 0) {
      setMovError('Ingresa un monto válido mayor a 0');
      return;
    }
    if (movType === 'GASTO' && movIsSalaryAdvance && !movLinkedCommitmentId) {
      setMovError('Selecciona el sueldo o gasto fijo del trabajador para descontar este vale');
      return;
    }

    const movPayMeta: {
      paymentCurrencyType: ExpensePaymentCurrency;
      paymentMethod: ExpensePaymentMethod;
      bsPaymentChannel?: 'PAGO_MOVIL' | 'TRANSFERENCIA';
    } =
      movPaymentKey === 'PAGO_MOVIL'
        ? {
            paymentCurrencyType: 'BS',
            paymentMethod: 'Pago Móvil',
            bsPaymentChannel: 'PAGO_MOVIL',
          }
        : movPaymentKey === 'TRANSFERENCIA'
          ? {
              paymentCurrencyType: 'BS',
              paymentMethod: 'Transferencia Bancaria Bs',
              bsPaymentChannel: 'TRANSFERENCIA',
            }
          : movPaymentKey === 'TARJETA'
            ? {
                paymentCurrencyType: 'PUNTO_VENTA',
                paymentMethod: 'Punto de Venta (Bs)',
              }
            : movPaymentKey === 'EFECTIVO_BS'
              ? {
                  paymentCurrencyType: 'EFECTIVO_BS',
                  paymentMethod: 'Efectivo Bs',
                }
              : movPaymentKey === 'USDT'
                ? {
                    paymentCurrencyType: 'USDT',
                    paymentMethod: 'USDT (Binance Pay)',
                  }
                : {
                    paymentCurrencyType: 'EFECTIVO_USD',
                    paymentMethod: 'Efectivo en Dólares ($)',
                  };

    const shouldDeductMovCommission =
      movType === 'GASTO' &&
      movPaymentKey === 'PAGO_MOVIL' &&
      movIncludeBankCommission &&
      movBankCommissionPreview.bs > 0;

    const res = recordTreasuryMovement({
      date: movDate,
      type: movType,
      accountId: movAccountId,
      category: movCategory.trim() || (movType === 'INGRESO' ? 'Ingreso Operativo' : 'Otros Gastos'),
      description: movDescription.trim(),
      beneficiary: movBeneficiary.trim() || undefined,
      amountInput: amount,
      inputCurrency: movInputCurrency,
      bcvRate,
      reference: movReference.trim() || undefined,
      syncToExpense: movType === 'GASTO' && movSyncExpense,
      isSalaryAdvance: movType === 'GASTO' && movIsSalaryAdvance,
      linkedCommitmentId:
        movType === 'GASTO' && movIsSalaryAdvance ? movLinkedCommitmentId : undefined,
      creditPersonalAccountId:
        movType === 'GASTO' && movCreditPersonalAccountId
          ? movCreditPersonalAccountId
          : undefined,
      ...(movType === 'GASTO'
        ? {
            paymentCurrencyType: movPayMeta.paymentCurrencyType,
            paymentMethod: movPayMeta.paymentMethod,
            bsPaymentChannel: movPayMeta.bsPaymentChannel,
            bankCommissionPercent: shouldDeductMovCommission
              ? movBankCommissionPreview.percent
              : undefined,
            bankCommissionUSD: shouldDeductMovCommission
              ? movBankCommissionPreview.usd
              : undefined,
            bankCommissionBs: shouldDeductMovCommission
              ? movBankCommissionPreview.bs
              : undefined,
            deductBankCommission: shouldDeductMovCommission,
          }
        : {}),
    });

    if (res) {
      const advanceFeedback = res.updatedCommitment
        ? ` · Vale descontado de "${res.updatedCommitment.title}" (Restante: ${formatUSD(res.updatedCommitment.amountUSD)}).`
        : '';
      const personalFeedback =
        movType === 'GASTO' && movCreditPersonalAccountId
          ? ' · Acreditado en tu Cuenta Personal.'
          : '';
      const commFeedback = res.commissionMovement
        ? ` · Comisión bancaria Pago Móvil descontada: ${formatBs(res.commissionMovement.amountBs)}.`
        : '';
      showBanner(
        'success',
        `${movType === 'INGRESO' ? 'Ingreso' : 'Gasto'} registrado (${res.movement.movementNumber}). Saldo actualizado en ${res.account.name}.${commFeedback}${advanceFeedback}${personalFeedback}`
      );
      setIsMovementModalOpen(false);
    } else {
      setMovError('No se pudo registrar el movimiento.');
    }
  };

  const selectedMovementPreviewUSD = useMemo(() => {
    const val = parseFloat(movAmountInput || '0');
    if (isNaN(val) || val <= 0) return 0;
    if (movInputCurrency === 'BS') {
      return Math.round((val / bcvRate) * 100) / 100;
    }
    return Math.round(val * 100) / 100;
  }, [movAmountInput, movInputCurrency, bcvRate]);

  const movBankCommissionPreview = useMemo(() => {
    if (movType !== 'GASTO' || movPaymentKey !== 'PAGO_MOVIL' || !movIncludeBankCommission) {
      return { percent: undefined as number | undefined, bs: 0, usd: 0, totalBs: 0 };
    }
    const amt = parseFloat(movAmountInput || '0');
    if (isNaN(amt) || amt <= 0) {
      return { percent: undefined as number | undefined, bs: 0, usd: 0, totalBs: 0 };
    }
    const baseBs = movInputCurrency === 'BS' ? amt : amt * bcvRate;
    const raw = parseFloat(movBankCommissionInput || '0');
    if (isNaN(raw) || raw <= 0 || baseBs <= 0) {
      return { percent: undefined as number | undefined, bs: 0, usd: 0, totalBs: baseBs };
    }
    if (movBankCommissionMode === 'PERCENT') {
      const bs = Math.round(baseBs * (raw / 100) * 100) / 100;
      const usd = Math.round((bs / bcvRate) * 100) / 100;
      return { percent: raw, bs, usd, totalBs: Math.round((baseBs + bs) * 100) / 100 };
    }
    const bs = Math.round(raw * 100) / 100;
    const usd = Math.round((bs / bcvRate) * 100) / 100;
    return { percent: undefined as number | undefined, bs, usd, totalBs: Math.round((baseBs + bs) * 100) / 100 };
  }, [
    movType,
    movPaymentKey,
    movIncludeBankCommission,
    movBankCommissionMode,
    movBankCommissionInput,
    movAmountInput,
    movInputCurrency,
    bcvRate,
  ]);

  // Sorted accounts for USDT purchase selectors
  const usdtWalletAccounts = useMemo(
    () =>
      treasuryAccounts.filter(
        (a) => a.group === 'BILLETERA_DIVISAS' || a.currency === 'USDT'
      ),
    [treasuryAccounts]
  );

  const usdtSourceCandidates = useMemo(() => {
    return [...treasuryAccounts]
      .filter((a) => a.id !== usdtTargetAccountId)
      .sort((a, b) => {
        const score = (acc: TreasuryAccount) =>
          acc.currency === 'BS' && acc.group === 'BANCO_NACIONAL'
            ? 0
            : acc.currency === 'BS'
              ? 1
              : acc.group === 'EFECTIVO'
                ? 2
                : 3;
        return score(a) - score(b);
      });
  }, [treasuryAccounts, usdtTargetAccountId]);

  const usdtPurchasePreview = useMemo(() => {
    const spentBs = parseFloat(usdtSpentBsInput || '0');
    const purchasedUsdt = parseFloat(usdtPurchasedInput || '0');
    const validSpentBs = !isNaN(spentBs) && spentBs > 0 ? Math.round(spentBs * 100) / 100 : 0;
    const validUsdt =
      !isNaN(purchasedUsdt) && purchasedUsdt > 0 ? Math.round(purchasedUsdt * 100) / 100 : 0;
    const effectiveRate =
      validSpentBs > 0 && validUsdt > 0
        ? Math.round((validSpentBs / validUsdt) * 100) / 100
        : 0;
    const sourceAcc = treasuryAccounts.find((a) => a.id === usdtSourceAccountId) || null;
    const targetAcc = treasuryAccounts.find((a) => a.id === usdtTargetAccountId) || null;
    const sourceDeductNative =
      sourceAcc && validSpentBs > 0
        ? sourceAcc.currency === 'BS'
          ? validSpentBs
          : Math.round((validSpentBs / bcvRate) * 100) / 100
        : 0;
    const sourceNextNative = sourceAcc
      ? Math.round(((Number(sourceAcc.nativeBalance) || 0) - sourceDeductNative) * 100) / 100
      : 0;
    const targetNextNative = targetAcc
      ? Math.round(
          ((Number(targetAcc.nativeBalance) || 0) +
            (targetAcc.currency === 'BS' ? validSpentBs : validUsdt)) *
            100
        ) / 100
      : 0;
    const exceedsSourceBalance = Boolean(
      sourceAcc && sourceDeductNative > (Number(sourceAcc.nativeBalance) || 0) + 0.009
    );

    return {
      validSpentBs,
      validUsdt,
      effectiveRate,
      sourceAcc,
      targetAcc,
      sourceDeductNative,
      sourceNextNative,
      targetNextNative,
      exceedsSourceBalance,
    };
  }, [
    usdtSpentBsInput,
    usdtPurchasedInput,
    usdtSourceAccountId,
    usdtTargetAccountId,
    treasuryAccounts,
    bcvRate,
  ]);

  // Sorted accounts & live preview for Cash USD purchase
  const cashUsdTargetAccounts = useMemo(
    () => treasuryAccounts.filter((a) => a.group === 'EFECTIVO' && a.currency === 'USD'),
    [treasuryAccounts]
  );

  const cashUsdSourceCandidates = useMemo(() => {
    return [...treasuryAccounts]
      .filter((a) => a.id !== cashUsdTargetAccountId)
      .sort((a, b) => {
        const score = (acc: TreasuryAccount) =>
          acc.currency === 'BS' && acc.group === 'BANCO_NACIONAL'
            ? 0
            : acc.currency === 'BS' && acc.group === 'EFECTIVO'
              ? 1
              : acc.currency === 'USDT'
                ? 2
                : 3;
        return score(a) - score(b);
      });
  }, [treasuryAccounts, cashUsdTargetAccountId]);

  const cashUsdPurchasePreview = useMemo(() => {
    const sourceAcc = treasuryAccounts.find((a) => a.id === cashUsdSourceAccountId) || null;
    const targetAcc = treasuryAccounts.find((a) => a.id === cashUsdTargetAccountId) || null;
    const spentCurrency: 'BS' | 'USD' | 'USDT' = sourceAcc?.currency || 'BS';

    const spentVal = parseFloat(cashUsdSpentInput || '0');
    const purchasedVal = parseFloat(cashUsdPurchasedInput || '0');
    const validSpent = !isNaN(spentVal) && spentVal > 0 ? Math.round(spentVal * 100) / 100 : 0;
    const validUsd =
      !isNaN(purchasedVal) && purchasedVal > 0 ? Math.round(purchasedVal * 100) / 100 : 0;

    const rawCommInput = parseFloat(cashUsdCommissionInput || '0');
    const commissionAmount =
      spentCurrency === 'BS' &&
      cashUsdPaymentChannel === 'PAGO_MOVIL' &&
      cashUsdIncludeCommission &&
      !isNaN(rawCommInput) &&
      rawCommInput > 0
        ? cashUsdCommissionMode === 'PERCENT'
          ? validSpent > 0
            ? Math.round(validSpent * (rawCommInput / 100) * 100) / 100
            : 0
          : Math.round(rawCommInput * 100) / 100
        : 0;

    const totalSourceDeduct = Math.round((validSpent + commissionAmount) * 100) / 100;

    const effectiveRate =
      spentCurrency === 'BS' && validSpent > 0 && validUsd > 0
        ? Math.round((validSpent / validUsd) * 100) / 100
        : 0;
    const diffAmount =
      spentCurrency !== 'BS' && validSpent > 0 && validUsd > 0
        ? Math.round((validSpent - validUsd) * 100) / 100
        : 0;

    const sourceNextNative = sourceAcc
      ? Math.round(((Number(sourceAcc.nativeBalance) || 0) - totalSourceDeduct) * 100) / 100
      : 0;
    const targetNextNative = targetAcc
      ? Math.round(
          ((Number(targetAcc.nativeBalance) || 0) +
            (targetAcc.currency === 'BS' ? validUsd * bcvRate : validUsd)) *
            100
        ) / 100
      : 0;
    const exceedsSourceBalance = Boolean(
      sourceAcc && totalSourceDeduct > (Number(sourceAcc.nativeBalance) || 0) + 0.009
    );

    return {
      sourceAcc,
      targetAcc,
      spentCurrency,
      validSpent,
      validUsd,
      commissionAmount,
      totalSourceDeduct,
      effectiveRate,
      diffAmount,
      sourceNextNative,
      targetNextNative,
      exceedsSourceBalance,
    };
  }, [
    treasuryAccounts,
    cashUsdSourceAccountId,
    cashUsdTargetAccountId,
    cashUsdSpentInput,
    cashUsdPurchasedInput,
    cashUsdPaymentChannel,
    cashUsdIncludeCommission,
    cashUsdCommissionMode,
    cashUsdCommissionInput,
    bcvRate,
  ]);

  const usdtSaleTargetCandidates = useMemo(() => {
    return [...treasuryAccounts]
      .filter((a) => a.id !== usdtSaleSourceAccountId)
      .sort((a, b) => {
        const score = (acc: TreasuryAccount) =>
          acc.currency === 'BS' && acc.group === 'BANCO_NACIONAL'
            ? 0
            : acc.currency === 'BS'
              ? 1
              : acc.group === 'EFECTIVO'
                ? 2
                : 3;
        return score(a) - score(b);
      });
  }, [treasuryAccounts, usdtSaleSourceAccountId]);

  const usdtSalePreview = useMemo(() => {
    const soldUsdt = parseFloat(usdtSoldInput || '0');
    const receivedVal = parseFloat(usdtReceivedInput || '0');
    const validSoldUsdt =
      !isNaN(soldUsdt) && soldUsdt > 0 ? Math.round(soldUsdt * 100) / 100 : 0;
    const validReceived =
      !isNaN(receivedVal) && receivedVal > 0 ? Math.round(receivedVal * 100) / 100 : 0;
    const sourceAcc = treasuryAccounts.find((a) => a.id === usdtSaleSourceAccountId) || null;
    const targetAcc = treasuryAccounts.find((a) => a.id === usdtSaleTargetAccountId) || null;
    const receivedCurrency: 'BS' | 'USD' =
      !targetAcc || targetAcc.currency === 'BS' ? 'BS' : 'USD';
    const effectiveRate =
      receivedCurrency === 'BS' && validReceived > 0 && validSoldUsdt > 0
        ? Math.round((validReceived / validSoldUsdt) * 100) / 100
        : 0;
    const sourceDeductNative =
      sourceAcc && validSoldUsdt > 0
        ? sourceAcc.currency === 'BS'
          ? receivedCurrency === 'BS'
            ? validReceived
            : Math.round(validReceived * bcvRate * 100) / 100
          : validSoldUsdt
        : 0;
    const sourceNextNative = sourceAcc
      ? Math.round(((Number(sourceAcc.nativeBalance) || 0) - sourceDeductNative) * 100) / 100
      : 0;
    const targetCreditNative =
      targetAcc && validReceived > 0 ? validReceived : 0;
    const targetNextNative = targetAcc
      ? Math.round(((Number(targetAcc.nativeBalance) || 0) + targetCreditNative) * 100) / 100
      : 0;
    const exceedsSourceBalance = Boolean(
      sourceAcc && sourceDeductNative > (Number(sourceAcc.nativeBalance) || 0) + 0.009
    );

    return {
      validSoldUsdt,
      validReceived,
      receivedCurrency,
      effectiveRate,
      sourceAcc,
      targetAcc,
      sourceDeductNative,
      sourceNextNative,
      targetCreditNative,
      targetNextNative,
      exceedsSourceBalance,
    };
  }, [
    usdtSoldInput,
    usdtReceivedInput,
    usdtSaleSourceAccountId,
    usdtSaleTargetAccountId,
    treasuryAccounts,
    bcvRate,
  ]);

  // National Bank accounts eligible for bank-to-bank transfers (business + personal bank accounts e.g. Bancamiga)
  const nationalBankAccounts = useMemo(
    () => treasuryAccounts.filter((a) => a.group === 'BANCO_NACIONAL'),
    [treasuryAccounts]
  );

  const personalBankAccounts = useMemo(
    () =>
      personalAccounts.filter(
        (a) =>
          a.group === 'BANCO_NACIONAL' ||
          a.currency === 'BS' ||
          /bancamiga|banco|banesco|provincial|mercantil|bnc|venezuela|exterior|plaza|tesoro|bicentenario|activo|caroni|sofitasa|banplus/i.test(
            `${a.name} ${a.institution || ''}`
          )
      ),
    [personalAccounts]
  );

  const transferableBankAccounts = useMemo(
    () => [...nationalBankAccounts, ...personalBankAccounts],
    [nationalBankAccounts, personalBankAccounts]
  );

  const hasPersonalBancamigaAccount = useMemo(
    () =>
      personalAccounts.some((a) =>
        /bancamiga/i.test(`${a.name} ${a.institution || ''}`)
      ),
    [personalAccounts]
  );

  const activeOwnerDebts = useMemo(
    () =>
      treasuryDebts.filter(
        (d) =>
          (Boolean(d.isPersonalOwnerLoan) || Boolean(d.linkedPersonalAccountId)) &&
          d.status !== 'PAGADA' &&
          d.remainingAmountUSD > 0.009
      ),
    [treasuryDebts]
  );

  const handleQuickCreateAndSelectPersonalBancamiga = () => {
    const existingBancamiga = personalAccounts.find((a) =>
      /bancamiga/i.test(`${a.name} ${a.institution || ''}`)
    );
    const bancamigaAcc =
      existingBancamiga ||
      addTreasuryAccount({
        name: 'Bancamiga Personal (Bs)',
        ownerName: 'Propietario',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        nativeBalance: 0,
        institution: 'Bancamiga',
        isPersonalAccount: true,
        notes:
          'Cuenta personal de Bancamiga (fuera de tesorería del negocio) para transferencias y préstamos al negocio.',
      });

    setTransferSourceAccountId(bancamigaAcc.id);
    const currentTargetIsValid = transferableBankAccounts.some(
      (b) => b.id === transferTargetAccountId && b.id !== bancamigaAcc.id
    );
    if (!currentTargetIsValid || transferTargetAccountId === bancamigaAcc.id) {
      const preferredTarget =
        nationalBankAccounts.find((b) => b.id !== bancamigaAcc.id) ||
        transferableBankAccounts.find((b) => b.id !== bancamigaAcc.id);
      setTransferTargetAccountId(preferredTarget?.id || '');
    }
    setTransferInputCurrency(bancamigaAcc.currency === 'USD' ? 'USD' : 'BS');
    setTransferRegisterAsOwnerDebt(true);
    setTransferError('');
  };

  const openBankTransferModal = (preselectedSourceId?: string) => {
    if (transferableBankAccounts.length === 0) {
      showBanner(
        'info',
        'Agrega al menos una cuenta bancaria para realizar transferencias.'
      );
      openNewAccountModal('BANCO_NACIONAL');
      return;
    }

    const source =
      (preselectedSourceId &&
        transferableBankAccounts.find((b) => b.id === preselectedSourceId)) ||
      nationalBankAccounts[0] ||
      transferableBankAccounts[0];
    const target =
      transferableBankAccounts.find((b) => b.id !== source.id && !b.isPersonalAccount) ||
      transferableBankAccounts.find((b) => b.id !== source.id);

    setTransferSourceAccountId(source.id);
    setTransferTargetAccountId(target?.id || '');
    setTransferInputCurrency(source.currency === 'USD' ? 'USD' : 'BS');
    setTransferAmountInput('');
    setTransferCommissionMode('AMOUNT');
    setTransferCommissionInput('');
    setTransferDate(todayStr);
    setTransferReference('');
    setTransferNotes('');
    setTransferError('');
    setTransferRegisterAsOwnerDebt(true);
    setTransferOwnerDebtMode('NEW');
    setTransferTargetDebtId(activeOwnerDebts[0]?.id || '');
    setTransferDebtTitle('');
    setTransferDebtPriority('ALTA');
    setTransferDebtDueDate('');
    setTransferBusinessToPersonalMode(activeOwnerDebts.length > 0 ? 'DEBT_PAYMENT' : 'TRANSFER');
    setIsBankTransferModalOpen(true);
  };

  const handleSwapBankTransferAccounts = () => {
    setTransferSourceAccountId(transferTargetAccountId);
    setTransferTargetAccountId(transferSourceAccountId);
    if (transferError) setTransferError('');
  };

  const bankTransferPreview = useMemo(() => {
    const sourceAcc =
      transferableBankAccounts.find((a) => a.id === transferSourceAccountId) || null;
    const targetAcc =
      transferableBankAccounts.find((a) => a.id === transferTargetAccountId) || null;

    const sourceIsPersonal = Boolean(sourceAcc?.isPersonalAccount);
    const targetIsPersonal = Boolean(targetAcc?.isPersonalAccount);
    const isPersonalToBusiness = sourceIsPersonal && Boolean(targetAcc) && !targetIsPersonal;
    const isBusinessToPersonal = Boolean(sourceAcc) && !sourceIsPersonal && targetIsPersonal;
    const isBothPersonal = sourceIsPersonal && targetIsPersonal;

    const rawAmount = parseFloat(transferAmountInput || '0');
    const validAmount = !isNaN(rawAmount) && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : 0;

    const rawCommissionVal = parseFloat(transferCommissionInput || '0');
    const validCommissionRaw =
      !isNaN(rawCommissionVal) && rawCommissionVal > 0 ? rawCommissionVal : 0;

    const computedCommissionInput =
      transferCommissionMode === 'PERCENT'
        ? Math.round(validAmount * (validCommissionRaw / 100) * 100) / 100
        : Math.round(validCommissionRaw * 100) / 100;

    const amountBs =
      transferInputCurrency === 'BS'
        ? validAmount
        : Math.round(validAmount * bcvRate * 100) / 100;
    const amountUSD =
      transferInputCurrency === 'USD'
        ? validAmount
        : Math.round((validAmount / bcvRate) * 100) / 100;

    const commissionBs =
      transferInputCurrency === 'BS'
        ? computedCommissionInput
        : Math.round(computedCommissionInput * bcvRate * 100) / 100;
    const commissionUSD =
      transferInputCurrency === 'USD'
        ? computedCommissionInput
        : Math.round((computedCommissionInput / bcvRate) * 100) / 100;

    const totalSourceBs = Math.round((amountBs + commissionBs) * 100) / 100;
    const totalSourceUSD = Math.round((amountUSD + commissionUSD) * 100) / 100;

    const sourceDeductNative = sourceAcc
      ? sourceAcc.currency === 'BS'
        ? totalSourceBs
        : totalSourceUSD
      : 0;
    const sourceTransferNative = sourceAcc
      ? sourceAcc.currency === 'BS'
        ? amountBs
        : amountUSD
      : 0;
    const sourceCommissionNative = sourceAcc
      ? sourceAcc.currency === 'BS'
        ? commissionBs
        : commissionUSD
      : 0;
    const targetCreditNative = targetAcc
      ? targetAcc.currency === 'BS'
        ? amountBs
        : amountUSD
      : 0;

    const sourceNextNative = sourceAcc
      ? Math.round(((Number(sourceAcc.nativeBalance) || 0) - sourceDeductNative) * 100) / 100
      : 0;
    const targetNextNative = targetAcc
      ? Math.round(((Number(targetAcc.nativeBalance) || 0) + targetCreditNative) * 100) / 100
      : 0;

    const exceedsSourceBalance = Boolean(
      sourceAcc && sourceDeductNative > (Number(sourceAcc.nativeBalance) || 0) + 0.009
    );

    return {
      sourceAcc,
      targetAcc,
      sourceIsPersonal,
      targetIsPersonal,
      isPersonalToBusiness,
      isBusinessToPersonal,
      isBothPersonal,
      validAmount,
      computedCommissionInput,
      amountBs,
      amountUSD,
      commissionBs,
      commissionUSD,
      totalSourceBs,
      totalSourceUSD,
      sourceDeductNative,
      sourceTransferNative,
      sourceCommissionNative,
      targetCreditNative,
      sourceNextNative,
      targetNextNative,
      exceedsSourceBalance,
    };
  }, [
    transferableBankAccounts,
    transferSourceAccountId,
    transferTargetAccountId,
    transferAmountInput,
    transferCommissionMode,
    transferCommissionInput,
    transferInputCurrency,
    bcvRate,
  ]);

  const handleSaveBankTransfer = (e: React.FormEvent) => {
    e.preventDefault();

    if (!transferSourceAccountId || !transferTargetAccountId) {
      setTransferError('Selecciona la cuenta bancaria de origen y la cuenta de destino.');
      return;
    }
    if (transferSourceAccountId === transferTargetAccountId) {
      setTransferError('La cuenta de origen y la cuenta de destino deben ser diferentes.');
      return;
    }
    if (bankTransferPreview.validAmount <= 0) {
      setTransferError('Ingresa un monto a transferir mayor a 0.');
      return;
    }
    if (
      bankTransferPreview.isPersonalToBusiness &&
      transferRegisterAsOwnerDebt &&
      transferOwnerDebtMode === 'EXISTING' &&
      !transferTargetDebtId
    ) {
      setTransferError('Selecciona la deuda activa a la que deseas sumar esta transferencia.');
      return;
    }
    if (
      bankTransferPreview.isBusinessToPersonal &&
      transferBusinessToPersonalMode === 'DEBT_PAYMENT' &&
      activeOwnerDebts.length > 0 &&
      !transferTargetDebtId
    ) {
      setTransferError('Selecciona la deuda hacia tu cuenta personal que deseas abonar.');
      return;
    }

    const res = recordBankTransfer({
      date: transferDate || todayStr,
      sourceAccountId: transferSourceAccountId,
      targetAccountId: transferTargetAccountId,
      amount: bankTransferPreview.validAmount,
      commission: bankTransferPreview.computedCommissionInput,
      inputCurrency: transferInputCurrency,
      bcvRate,
      reference: transferReference.trim() || undefined,
      notes: transferNotes.trim() || undefined,
      registerAsOwnerDebt: bankTransferPreview.isPersonalToBusiness
        ? transferRegisterAsOwnerDebt
        : false,
      targetDebtId:
        bankTransferPreview.isPersonalToBusiness &&
        transferRegisterAsOwnerDebt &&
        transferOwnerDebtMode === 'EXISTING'
          ? transferTargetDebtId
          : bankTransferPreview.isBusinessToPersonal &&
              transferBusinessToPersonalMode === 'DEBT_PAYMENT'
            ? transferTargetDebtId
            : undefined,
      debtTitle:
        bankTransferPreview.isPersonalToBusiness &&
        transferRegisterAsOwnerDebt &&
        transferOwnerDebtMode === 'NEW'
          ? transferDebtTitle.trim() || undefined
          : undefined,
      debtPriority: transferDebtPriority,
      debtDueDate: transferDebtDueDate || undefined,
      businessToPersonalMode: bankTransferPreview.isBusinessToPersonal
        ? transferBusinessToPersonalMode
        : undefined,
    });

    if (res) {
      const feeMsg =
        res.commissionBs > 0
          ? ` · Comisión descontada de ${res.sourceAccount.name}: ${formatBs(res.commissionBs)}`
          : '';
      const debtMsg = res.debt
        ? bankTransferPreview.isPersonalToBusiness
          ? ` · Deuda ${res.debt.debtNumber} (${formatUSD(res.transferredUSD)}) registrada hacia ${res.sourceAccount.name}.`
          : ` · Abono aplicado a deuda ${res.debt.debtNumber}.`
        : '.';
      showBanner(
        'success',
        `Transferencia registrada: ${formatBs(res.transferredBs)} de ${res.sourceAccount.name} → ${res.targetAccount.name}${feeMsg}${debtMsg}`
      );
      setIsBankTransferModalOpen(false);
    } else {
      setTransferError('No se pudo registrar la transferencia. Verifica las cuentas y montos.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Tesorería y Finanzas
              </h1>
              <p className="text-xs text-slate-500">
                Control operativo de liquidez por cuentas, planificación de compromisos y flujo de caja · Tasa BCV:{' '}
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  Bs. {bcvRate.toFixed(2)}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCatManagerFeedback(null);
              setNewCatManagerInput('');
              setIsCategoriesModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-600" />
            Categorías ({expenseCategories.length + incomeCategories.length + commitmentCategories.length})
          </button>
          <button
            type="button"
            onClick={() => openNewAccountModal('EFECTIVO')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5 text-slate-500" />
            Nueva Cuenta
          </button>
          <button
            type="button"
            onClick={() => openBankTransferModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Transferir dinero entre cuentas de Bancos Nacionales con opción de comisión bancaria"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600" />
            Transferir Bancos
          </button>
          <button
            type="button"
            onClick={openNewCommitmentModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
            Planificar Pago
          </button>
          <button
            type="button"
            onClick={() => {
              const targetPhone = settings.whatsapp || settings.phone || '';
              const { message, url } = buildTreasuryBalancesWhatsAppMessage(
                treasuryAccounts,
                settings,
                targetPhone
              );
              setWhatsappModalData({
                title: 'Reporte de Tesorería (WhatsApp)',
                message,
                url,
                phone: targetPhone,
                recipientName: 'Mi WhatsApp',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Enviar resumen de saldos en bancos, efectivo y Binance por WhatsApp"
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
            Reporte WhatsApp
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!isTelegramConfigured(settings)) {
                showBanner(
                  'error',
                  'Configura primero el Bot Token y el Chat ID de Telegram en Ajustes (solo administrador).'
                );
                return;
              }
              setIsSendingTelegramSummary(true);
              try {
                const text = buildTelegramDailySummaryMessage({
                  dateYMD: todayStr,
                  sales,
                  serviceOrders,
                  expenses,
                  treasuryAccounts,
                  treasuryMovements,
                  settings,
                });
                const res = await sendTelegramMessage({
                  botToken: settings.telegramBotToken,
                  chatId: settings.telegramChatId,
                  text,
                });
                if (res.ok) {
                  showBanner('success', 'Resumen del día enviado a Telegram correctamente.');
                } else {
                  showBanner(
                    'error',
                    res.error || 'No se pudo enviar el resumen del día a Telegram.'
                  );
                }
              } finally {
                setIsSendingTelegramSummary(false);
              }
            }}
            disabled={isSendingTelegramSummary}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-900 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSendingTelegramSummary ? 'opacity-70 cursor-not-allowed' : ''
            }`}
            title="Enviar cuadre total del día en un solo mensaje a Telegram"
          >
            <Send className="w-3.5 h-3.5 text-sky-600" />
            {isSendingTelegramSummary ? 'Enviando...' : 'Enviar Resumen del Día a Telegram'}
          </button>
          <button
            type="button"
            onClick={() => openMovementModal('GASTO')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            Registrar Gasto o Ingreso
          </button>
        </div>
      </div>

      {/* Transient Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedbackBanner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Segmented Section Switcher: Tesorería del Negocio vs Cuenta Personal */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTreasurySection('BUSINESS')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTreasurySection === 'BUSINESS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Landmark className="w-3.5 h-3.5 text-slate-700" />
            <span>Tesorería del Negocio</span>
            <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
              {formatUSD(totalLiquidityUSD)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTreasurySection('PERSONAL')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTreasurySection === 'PERSONAL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck
              className={`w-3.5 h-3.5 ${
                activeTreasurySection === 'PERSONAL' ? 'text-amber-400' : 'text-slate-500'
              }`}
            />
            <span>Cuenta Personal (Dueño)</span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                activeTreasurySection === 'PERSONAL' ? 'text-amber-300' : 'text-slate-500'
              }`}
            >
              {formatUSD(personalAccountsTotalUSD)}
            </span>
          </button>
        </div>

        <div className="px-2 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {personalAccounts.length === 0
              ? 'Cuenta personal aislada (no suma en Tesorería)'
              : `${personalAccounts.length} ${personalAccounts.length === 1 ? 'cuenta personal' : 'cuentas personales'} fuera de Tesorería`}
          </span>
          {activeOwnerDebtsSummary.count > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setActiveTreasurySection('PERSONAL')}
                className="font-semibold text-amber-700 hover:text-amber-800 cursor-pointer whitespace-nowrap"
              >
                Deuda a tu favor: {formatUSD(activeOwnerDebtsSummary.total)} ({activeOwnerDebtsSummary.count})
              </button>
            </>
          )}
        </div>
      </div>

      {activeTreasurySection === 'PERSONAL' ? (
        <PersonalTreasurySection showBanner={showBanner} />
      ) : (
        <>
      {/* Auto-POS Quick Notice & Reconciliation Banner */}
      {(() => {
        if (autoPosBannerDismissed) return null;
        const notice = getAutoPosNoticeItems(treasuryMovements, treasuryCommitments, todayStr);
        if (notice.autoMovements.length === 0 && notice.pendingCommitments.length === 0) {
          return null;
        }
        return (
          <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Cargos automáticos Banesco POS (Auto-POS)
                    {notice.totalPendingCount > 0 ? (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px] font-bold">
                        {notice.totalPendingCount} pendiente(s) de conciliar
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {notice.totalTodayBs > 0
                      ? `Hoy descontado: ${formatBs(notice.totalTodayBs)} (Ref. ${formatUSD(notice.totalTodayUSD)}) · Ajusta el monto exacto en Bs. si el banco cobró distinto.`
                      : 'Revisa el estado de cuenta bancario y concilia el monto exacto en Bs.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAutoPosBannerDismissed(true);
                  try {
                    window.sessionStorage.setItem(autoPosDismissKey, '1');
                  } catch {}
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-amber-300 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0"
                title="Ocultar aviso en esta sesión sin borrar los movimientos"
              >
                <X className="w-3.5 h-3.5" />
                Ocultar aviso
              </button>
            </div>

            <div className="space-y-1.5">
              {notice.autoMovements.map((mv) => {
                const isConciliado = mv.reconciliationStatus === 'CONCILIADO';
                return (
                  <div
                    key={mv.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-200/80 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{mv.description}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          Auto-POS
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            isConciliado
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}
                        >
                          {isConciliado ? 'Conciliado' : 'Pendiente de conciliar'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {mv.date} · {mv.accountName}
                        {mv.reference ? ` · Ref: ${mv.reference}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">{formatBs(mv.amountBs)}</p>
                        <p className="text-[10px] text-slate-500">Ref. {formatUSD(mv.amountUSD)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReconcileMovementModal(mv)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isConciliado ? 'Editar Bs.' : 'Ajustar Bs. / Conciliar'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {notice.pendingCommitments.map((cm) => {
                const estBs =
                  cm.isFixedBsAmount && Number(cm.fixedAmountBs) > 0
                    ? Number(cm.fixedAmountBs)
                    : (Number(cm.amountUSD) || 0) * bcvRate;
                return (
                  <div
                    key={cm.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-blue-200 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{cm.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          Auto-POS
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border bg-blue-50 text-blue-800 border-blue-200">
                          Pendiente de conciliar (sin descontar)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Corte: {cm.dueDate} · {cm.autoDeductAccountName || 'Cuenta Banesco Bs.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">Est. {formatBs(estBs)}</p>
                        <p className="text-[10px] text-slate-500">Ref. {formatUSD(cm.amountUSD)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReconcileCommitmentModal(cm)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        Ajustar Bs. / Conciliar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* 1. Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Liquidez Disponible */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Liquidez Disponible
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatUSD(totalLiquidityUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(totalLiquidityBs)}
            </p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>Cuentas consolidadas</span>
            <span className="font-semibold text-emerald-700 font-mono tabular-nums">
              {treasuryAccounts.length} {treasuryAccounts.length === 1 ? 'cuenta' : 'cuentas'}
            </span>
          </div>
        </div>

        {/* KPI 2: Compromisos por Pagar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Compromisos por Pagar
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatUSD(pendingCommitmentsUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(pendingCommitmentsBs)}
            </p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>Pendientes de pago</span>
            <span
              className={`font-semibold px-2 py-0.5 rounded-md border ${
                urgentCommitmentsCount > 0
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {urgentCommitmentsCount > 0
                ? `${urgentCommitmentsCount} próximos a vencer`
                : 'Al día'}
            </span>
          </div>
        </div>

        {/* KPI 3: Saldo Libre Proyectado (Auto-calculated) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Saldo Libre Proyectado
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                projectedFreeBalanceUSD >= 0
                  ? 'bg-slate-900 text-amber-400'
                  : 'bg-rose-50 text-rose-600'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p
              className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${
                projectedFreeBalanceUSD >= 0 ? 'text-slate-900' : 'text-rose-600'
              }`}
            >
              {projectedFreeBalanceUSD < 0 ? '-' : ''}
              {formatUSD(Math.abs(projectedFreeBalanceUSD))}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {projectedFreeBalanceBs < 0 ? '-' : ''}
              {formatBs(Math.abs(projectedFreeBalanceBs))}
            </p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>Liquidez − Compromisos</span>
            <span
              className={`font-semibold px-2 py-0.5 rounded-md border ${
                projectedFreeBalanceUSD >= 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {projectedFreeBalanceUSD >= 0 ? 'Superávit' : 'Déficit'}
            </span>
          </div>
        </div>

        {/* KPI 4: Cuentas por Cobrar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Cuentas por Cobrar
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatUSD(totalAccountsReceivableUSD)}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {formatBs(totalAccountsReceivableBs)}
            </p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <span>{pendingCreditSales.length} facturas pendientes</span>
            <button
              type="button"
              onClick={() => setCurrentView('admin_cuentas_cobrar')}
              className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
            >
              Ver cartera →
            </button>
          </div>
        </div>
      </div>

      {/* 2. Visual Breakdown of Balances by Account Group */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Desglose Visual de Saldos por Cuenta
            </h2>
            <p className="text-xs text-slate-500">
              Distribución de efectivo, bancos nacionales y billeteras digitales / divisas
            </p>
          </div>
          <div className="flex items-center gap-2">
            {treasuryAccounts.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  initializeDefaultTreasuryAccounts();
                  showBanner('success', 'Se crearon las cuentas base de Tesorería.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Crear cuentas base
              </button>
            )}
            <button
              type="button"
              onClick={() => openNewAccountModal('EFECTIVO')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar cuenta
            </button>
          </div>
        </div>

        {/* Visual Distribution Bar */}
        <div className="space-y-2">
          <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {accountBreakdown.map((grp) =>
              grp.sharePct > 0 ? (
                <div
                  key={grp.group}
                  style={{ width: `${grp.sharePct}%` }}
                  className={`${ACCOUNT_GROUP_META[grp.group].barColor} h-full transition-all duration-300`}
                  title={`${ACCOUNT_GROUP_META[grp.group].label}: ${grp.sharePct}%`}
                />
              ) : null
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            {accountBreakdown.map((grp) => {
              const meta = ACCOUNT_GROUP_META[grp.group];
              return (
                <div key={grp.group} className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${meta.barColor} shrink-0`} />
                  <span className="text-slate-600 font-medium">{meta.label}:</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatUSD(grp.totalUSD)}
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    ({grp.sharePct.toFixed(1)}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3 Account Group Columns */}
        {treasuryAccounts.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 space-y-3">
            <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Aún no hay cuentas de tesorería configuradas
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Crea las cuentas iniciales estándar (Efectivo USD/Bs, Banco Nacional y Billetera USDT) o agrega una cuenta personalizada.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  initializeDefaultTreasuryAccounts();
                  showBanner('success', 'Cuentas iniciales de Tesorería creadas.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Inicializar Cuentas Estándar
              </button>
              <button
                type="button"
                onClick={() => openNewAccountModal('EFECTIVO')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Cuenta Manual
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {accountBreakdown.map((grp) => {
              const meta = ACCOUNT_GROUP_META[grp.group];
              const GroupIcon = meta.icon;
              return (
                <div
                  key={grp.group}
                  className="rounded-xl bg-slate-50/70 border border-slate-200 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-8 h-8 rounded-lg ${meta.iconBg} flex items-center justify-center shrink-0`}>
                        <GroupIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 truncate">
                          {meta.label}
                        </h3>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {grp.sharePct.toFixed(1)}% de liquidez
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                        {formatUSD(grp.totalUSD)}
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewAccountModal(grp.group)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        + Añadir
                      </button>
                    </div>
                  </div>

                  {grp.accounts.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Sin cuentas en este grupo
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/70">
                      {grp.accounts.map((acc) => (
                        <div
                          key={acc.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 group"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {acc.name}
                              </span>
                              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                                {acc.currency}
                              </span>
                            </div>
                            {acc.institution && (
                              <p className="text-[11px] text-slate-500 truncate">
                                {acc.institution}
                                {acc.accountNumber ? ` · ${acc.accountNumber}` : ''}
                              </p>
                            )}
                            {(() => {
                              const accPending = pendingPosTotals.byAccount.get(acc.id);
                              if (!accPending || accPending.count <= 0) return null;
                              return (
                                <p className="mt-0.5 text-[10px] font-semibold text-amber-700 inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>
                                    En tránsito PV ({accPending.count}): +{formatBs(accPending.totalBs)} (mañana 7:00 a. m.)
                                  </span>
                                </p>
                              );
                            })()}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <p
                                className={`text-xs font-bold font-mono tabular-nums ${
                                  acc.liveUSD < 0 ? 'text-rose-600' : 'text-slate-900'
                                }`}
                              >
                                {formatNativeBalance(acc.currency, acc.nativeBalance)}
                              </p>
                              {acc.currency === 'BS' ? (
                                <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                  ≈ {formatUSD(acc.liveUSD)}
                                </p>
                              ) : (
                                <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                  ≈ {formatBs(acc.liveUSD * bcvRate)}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                              {grp.group === 'EFECTIVO' && acc.currency === 'USD' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCashUsdPurchaseModal(acc.id, quickCashUsdCardInput)
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center gap-0.5"
                                  title="Comprar dólares en efectivo y descontar de una cuenta de tesorería"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  <span>Comprar $</span>
                                </button>
                              )}
                              {grp.group === 'BANCO_NACIONAL' && transferableBankAccounts.length >= 1 && (
                                <button
                                  type="button"
                                  onClick={() => openBankTransferModal(acc.id)}
                                  className="px-2 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-900 text-[10px] font-bold cursor-pointer transition-colors inline-flex items-center gap-1"
                                  title={`Transferir desde ${acc.name} hacia otro banco o cuenta personal`}
                                >
                                  <ArrowLeftRight className="w-2.5 h-2.5" />
                                  <span>Transferir</span>
                                </button>
                              )}
                              {grp.group === 'BILLETERA_DIVISAS' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openUsdtPurchaseModal(acc.id, quickUsdtCardInput)}
                                    className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer transition-colors"
                                    title="Ingresar USDT comprados con Bs en esta billetera"
                                  >
                                    + USDT
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openUsdtSaleModal(acc.id, quickUsdtCardInput)}
                                    className="px-2 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-bold cursor-pointer transition-colors"
                                    title="Vender USDT de esta billetera y registrar a qué cuenta cayó el dinero"
                                  >
                                    Vender
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditAccountModal(acc)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
                                title="Editar cuenta o ajustar saldo"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  deleteTreasuryAccount(acc.id);
                                  showBanner('info', `Cuenta "${acc.name}" eliminada.`);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                                title="Eliminar cuenta"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {grp.group === 'EFECTIVO' && (
                    <div className="mt-auto pt-3 border-t border-emerald-200/80">
                      <div className="rounded-xl bg-emerald-50/90 border border-emerald-200/90 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="text-[11px] font-bold text-emerald-950 truncate">
                              Comprar Dólares en Efectivo
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                            Descuenta Tesorería
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            value={quickCashUsdCardInput}
                            onChange={(e) => setQuickCashUsdCardInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                openCashUsdPurchaseModal(
                                  grp.accounts.find((a) => a.currency === 'USD')?.id ||
                                    grp.accounts[0]?.id,
                                  quickCashUsdCardInput
                                );
                              }
                            }}
                            placeholder="Ej: 100 $"
                            className="flex-1 min-w-[100px] px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-mono font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              openCashUsdPurchaseModal(
                                grp.accounts.find((a) => a.currency === 'USD')?.id ||
                                  grp.accounts[0]?.id,
                                quickCashUsdCardInput
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-xs"
                            title="Comprar dólares en efectivo eligiendo de qué cuenta de tesorería se descuenta"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Comprar $</span>
                          </button>
                        </div>
                        <p className="text-[10px] text-emerald-900/80 leading-snug">
                          Elige de qué cuenta pagaste (Banco, Pago Móvil, Efectivo Bs o USDT) y se descontará automáticamente al sumar los dólares en caja.
                        </p>
                      </div>
                    </div>
                  )}

                  {grp.group === 'BANCO_NACIONAL' && (
                    <div className="mt-auto pt-3 border-t border-blue-200/80">
                      <div className="rounded-xl bg-blue-50/90 border border-blue-200/90 p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                            <span className="text-[11px] font-bold text-blue-950 truncate">
                              Transferir entre Bancos
                            </span>
                          </div>
                          <p className="text-[10px] text-blue-700/90 truncate mt-0.5">
                            {personalBankAccounts.length >= 1
                              ? 'Incluye tu cuenta personal (Bancamiga) con deuda al dueño'
                              : 'Entre bancos del negocio o agrega tu Bancamiga personal'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openBankTransferModal()}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-xs"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>{transferableBankAccounts.length >= 1 ? 'Transferir' : '+ Banco'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {grp.group === 'BILLETERA_DIVISAS' && (
                    <div className="mt-auto pt-3 border-t border-amber-200/80">
                      <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span className="text-[11px] font-bold text-amber-950 truncate">
                              Comprar o Vender USDT
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold text-amber-700 shrink-0">
                            Conecta con Tesorería
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            value={quickUsdtCardInput}
                            onChange={(e) => setQuickUsdtCardInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                openUsdtPurchaseModal(
                                  grp.accounts.find((a) => a.currency === 'USDT')?.id ||
                                    grp.accounts[0]?.id,
                                  quickUsdtCardInput
                                );
                              }
                            }}
                            placeholder="Ej: 100 USDT"
                            className="flex-1 min-w-[100px] px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-mono font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              openUsdtPurchaseModal(
                                grp.accounts.find((a) => a.currency === 'USDT')?.id ||
                                  grp.accounts[0]?.id,
                                quickUsdtCardInput
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-xs"
                            title="Comprar e ingresar USDT descontando de una cuenta de tesorería"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Ingresar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openUsdtSaleModal(
                                grp.accounts.find((a) => a.currency === 'USDT')?.id ||
                                  grp.accounts[0]?.id,
                                quickUsdtCardInput
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-xs"
                            title="Vender USDT desde Binance y elegir a qué cuenta cayó el dinero"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>Vender USDT</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Main Split Body: Left (Planificación de Pagos y Gastos Fijos) + Right (Progreso de Cobertura Mensual) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Section: Planificación de Pagos y Gastos Fijos (8 cols on xl, 9 cols on 2xl) */}
        <section className="xl:col-span-8 2xl:col-span-9 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">
                  Planificación de Pagos y Gastos Fijos
                </h2>
                <p className="text-xs text-slate-500">
                  Control de Gastos Fijos, Nómina/Sueldos y Proveedores con acciones rápidas sin desplazamiento
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeRecurringSeriesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const created = syncRecurringCommitments({ forceFillCurrentMonth: true });
                      if (created.length > 0) {
                        showBanner(
                          'success',
                          `Se agregaron ${created.length} pago(s) fijo(s) recurrente(s) correspondientes a este mes.`
                        );
                      } else {
                        showBanner(
                          'info',
                          'Todos los gastos fijos semanales y recurrentes de este mes ya están al día.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-xs font-semibold text-violet-900 cursor-pointer whitespace-nowrap shrink-0"
                    title="Generar ahora todas las fechas restantes del mes de tus gastos fijos semanales y recurrentes"
                  >
                    <Repeat className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    Cargar Mes ({activeRecurringSeriesCount})
                  </button>
                )}
                {unimportedUnpaidPurchaseCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const count = importUnpaidPurchaseOrdersToCommitments();
                      showBanner(
                        'success',
                        `Se importaron ${count} cuentas por pagar de Proveedores.`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-900 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Truck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Importar Proveedores ({unimportedUnpaidPurchaseCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={openNewCommitmentModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  Nuevo Compromiso
                </button>
              </div>
            </div>

            {/* Category + Status Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL', label: 'Todos' },
                  ...commitmentCategories.map((c) => ({
                    id: c.id,
                    label: getCommitmentCategoryMeta(c.id).shortLabel,
                  })),
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCommitmentCategoryFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      commitmentCategoryFilter === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
                {(
                  [
                    { id: 'ALL', label: 'Todos' },
                    { id: 'PENDING', label: 'Pendientes' },
                    { id: 'PAID', label: 'Pagados' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setCommitmentStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      commitmentStatusFilter === st.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Zero-Horizontal-Scroll Interactive Ledger List */}
          {filteredCommitments.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3">
              <CalendarClock className="w-9 h-9 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  Sin pagos planificados en este filtro
                </p>
                <p className="text-xs text-slate-500">
                  Agrega alquileres, sueldos o facturas de proveedores para controlar sus fechas límite y descontarlos de tus cuentas.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewCommitmentModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                Agregar Compromiso
              </button>
            </div>
          ) : (
            <div>
              {/* Compact Column Guide Header (visible on md+) */}
              <div className="hidden md:flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <span>Concepto, detalle y vencimiento</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="w-28 text-right">Monto</span>
                  <span className="w-[224px] text-right">Herramientas</span>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredCommitments.map((cm) => {
                  const catMeta = getCommitmentCategoryMeta(cm.category);
                  const statusInfo = getCommitmentDisplayStatus(cm);
                  const isBsCommitment = cm.paymentCurrency === 'BS';
                  const rateType: TreasuryCommitmentRateType = cm.exchangeRateType || 'BCV';
                  const rateMeta = COMMITMENT_RATE_META[rateType];
                  const effectiveBsRate = isBsCommitment
                    ? getEffectiveCommitmentBsRate(cm, bcvRate)
                    : null;
                  const canTakeVale = !cm.isPaid && cm.category !== 'PROVEEDORES';

                  return (
                    <div
                      key={cm.id}
                      className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/80 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      {/* Left: Title, Status, and Clean Inline Metadata */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <p className="text-[13px] font-semibold text-slate-900 leading-snug break-words">
                            {cm.title}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${statusInfo.textClass}`}
                          >
                            {statusInfo.status === 'PAGADO' && (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {statusInfo.status === 'PROXIMO_VENCER' && (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {statusInfo.status === 'PENDIENTE' && (
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {statusInfo.shortLabel}
                          </span>
                        </div>

                        {/* Unboxed Metadata Line with Typographic Separators */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">{catMeta.shortLabel}</span>
                          {cm.workerName && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-medium text-indigo-700">{cm.workerName}</span>
                            </>
                          )}
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums text-slate-600">
                            Límite {formatShortSpanishDate(cm.dueDate)} ({cm.dueDate})
                          </span>
                          {(() => {
                            const recText = getCommitmentRecurrenceBadgeText(cm);
                            if (!recText) return null;
                            const isPaused = cm.recurrenceActive === false;
                            return (
                              <>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    isPaused ? 'text-slate-400' : 'text-violet-700'
                                  }`}
                                >
                                  <Repeat className="w-3 h-3 shrink-0" />
                                  {recText}
                                  {cm.isAutoGenerated && !isPaused ? ' · Auto' : ''}
                                </span>
                              </>
                            );
                          })()}
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className={isBsCommitment ? 'text-blue-700 font-medium' : 'text-emerald-700 font-medium'}>
                            {isBsCommitment
                              ? cm.isFixedBsAmount && cm.fixedAmountBs
                                ? `Fijo ${formatBs(cm.fixedAmountBs)}`
                                : `Bs (${rateMeta.shortLabel})`
                              : 'Efectivo $'}
                          </span>
                          {(cm.isAutoPosCharge || cm.autoDeductOnOpen) && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  cm.autoDeductMode === 'PENDIENTE_CONCILIAR'
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                <CreditCard className="w-2.5 h-2.5" />
                                Auto-POS
                                {cm.autoDeductMode === 'PENDIENTE_CONCILIAR'
                                  ? ' · Por conciliar'
                                  : cm.autoDeductOnOpen
                                    ? ' · Débito auto'
                                    : ''}
                              </span>
                            </>
                          )}
                          {(cm.advancesTotalUSD || 0) > 0 && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-mono font-semibold text-indigo-700 tabular-nums">
                                Vales: -{formatUSD(cm.advancesTotalUSD || 0)}
                              </span>
                            </>
                          )}
                          {!cm.isPaid && (cm.reservedUSD || 0) > 0 && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                                Apartado: {formatUSD(cm.reservedUSD || 0)}
                              </span>
                            </>
                          )}
                          {cm.isPaid && cm.paidAccountName && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="text-slate-500">Vía {cm.paidAccountName}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Right: Amount + Complete Toolbar (Always Visible, Zero Overflow) */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t border-slate-100 md:border-t-0">
                        {/* Amount Column */}
                        <div className="text-left md:text-right md:w-28 shrink-0">
                          <p className="text-sm font-bold text-slate-900 font-mono tabular-nums leading-tight">
                            {formatUSD(cm.amountUSD)}
                          </p>
                          {(cm.advancesTotalUSD || 0) > 0 && (
                            <p className="text-[10px] text-indigo-700 font-mono tabular-nums">
                              Base:{' '}
                              {formatUSD(
                                cm.originalAmountUSD ||
                                  cm.amountUSD + (cm.advancesTotalUSD || 0)
                              )}
                            </p>
                          )}
                          {isBsCommitment && effectiveBsRate ? (
                            <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                              {formatBs(cm.amountUSD * effectiveBsRate)}
                            </p>
                          ) : (
                            <p className="text-[10px] text-emerald-700 font-medium">
                              Efectivo $
                            </p>
                          )}
                        </div>

                        {/* All Action Tools — Compact, Accessible, Zero Scroll */}
                        <div className="flex items-center justify-end gap-1 md:w-[224px] shrink-0">
                          {!cm.isPaid ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openPayCommitmentModal(cm)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                title="Marcar compromiso como pagado desde una cuenta"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" />
                                Pagar
                              </button>
                              {canTakeVale && (
                                <button
                                  type="button"
                                  onClick={() => openValeModalForCommitment(cm)}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                  title="Registrar vale / adelanto a este sueldo o gasto fijo"
                                >
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                  Vale
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setReservingCommitment(cm);
                                  setReserveInput(String(cm.reservedUSD || 0));
                                }}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer shrink-0"
                                title="Apartar monto para cobertura"
                                aria-label="Apartar monto para cobertura"
                              >
                                <PiggyBank className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-semibold px-2 whitespace-nowrap">
                              Liquidado
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditCommitmentModal(cm)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                            title="Editar compromiso"
                            aria-label="Editar compromiso"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteTreasuryCommitment(cm.id);
                              showBanner('info', `Compromiso "${cm.title}" eliminado.`);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                            title="Eliminar compromiso"
                            aria-label="Eliminar compromiso"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right Section: Progreso de Cobertura Mensual (4 cols on xl, 3 cols on 2xl) */}
        <section className="xl:col-span-4 2xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Progreso de Cobertura Mensual
              </h2>
              <p className="text-xs text-slate-500">
                Dinero disponible / apartado frente al total de gastos fijos del mes
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>

          {/* Main Coverage Percentage & Progress Bar */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-slate-600">
                Cobertura Total del Mes
              </span>
              <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {coverageStats.coveragePercent}%
              </span>
            </div>

            {/* Stacked Progress Bar: Paid (emerald-600) + Liquidity-backed/Reserved (amber-400) */}
            <div className="h-3.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
              <div
                style={{ width: `${coverageStats.paidPercent}%` }}
                className="bg-emerald-600 h-full transition-all duration-300"
                title={`Pagado: ${formatUSD(coverageStats.paidUSD)}`}
              />
              <div
                style={{
                  width: `${Math.max(
                    0,
                    coverageStats.coveragePercent - coverageStats.paidPercent
                  )}%`,
                }}
                className="bg-amber-400 h-full transition-all duration-300"
                title={`Disponible / Apartado para cubrir pendientes: ${formatUSD(
                  coverageStats.liquidityBackedUSD
                )}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <div>
                <p className="text-[11px] text-slate-500">Cubierto / Disponible</p>
                <p className="font-bold text-emerald-700 font-mono tabular-nums">
                  {formatUSD(coverageStats.effectiveCoveredUSD)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Total Compromisos Mes</p>
                <p className="font-bold text-slate-900 font-mono tabular-nums">
                  {formatUSD(coverageStats.totalMonthlyUSD)}
                </p>
              </div>
            </div>
          </div>

          {/* Key Coverage Breakdown Rows */}
          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" />
                <span className="text-slate-600">Ya pagado este mes</span>
              </div>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatUSD(coverageStats.paidUSD)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                <span className="text-slate-600">Apartado manualmente</span>
              </div>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatUSD(coverageStats.explicitlyReservedUSD)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">Pendiente total por pagar</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatUSD(coverageStats.pendingTotalUSD)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">Faltante por cubrir</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  coverageStats.uncoveredUSD > 0
                    ? 'text-rose-600'
                    : 'text-emerald-700'
                }`}
              >
                {coverageStats.uncoveredUSD > 0
                  ? formatUSD(coverageStats.uncoveredUSD)
                  : '$0.00 (100% cubierto)'}
              </span>
            </div>
          </div>

          {/* Per-Category Coverage Progress */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Avance por Categoría
            </p>
            {coverageStats.byCategory.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    {cat.label}{' '}
                    <span className="text-slate-400 font-normal">({cat.count})</span>
                  </span>
                  <span className="font-mono text-slate-800 tabular-nums font-semibold">
                    {formatUSD(cat.paidUSD + cat.reservedUSD)} / {formatUSD(cat.totalUSD)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    style={{ width: `${cat.pct}%` }}
                    className="h-full bg-slate-900 rounded-full transition-all duration-300"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 3.5. Deudas y Planificación de Pago */}
      <TreasuryDebtsSection showBanner={showBanner} />

      {/* 3.8. Ventas por Punto de Venta en Tránsito (Acreditación programada día siguiente 7:00 AM VET) */}
      {pendingPosMovements.length > 0 && (
        <section className="bg-amber-50/70 rounded-2xl border border-amber-200 overflow-hidden">
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/80">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <h2 className="text-sm font-bold text-amber-950">
                  Por Acreditar en SMCC Banesco · Punto de Venta ({pendingPosMovements.length})
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900">
                  No sumado aún a Tesorería
                </span>
              </div>
              <p className="text-xs text-amber-900/80">
                Estas ventas por Punto de Venta se registrarán automáticamente en Tesorería y se sumarán al saldo de SMCC Banesco al día siguiente después de las 7:00 a. m.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <p className="text-sm font-black font-mono text-amber-950 tabular-nums">
                  {formatBs(pendingPosTotals.totalBs)}
                </p>
                <p className="text-[11px] font-mono font-semibold text-amber-800 tabular-nums">
                  ≈ {formatUSD(pendingPosTotals.totalUSD)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPendingPosList((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer transition-colors"
              >
                {showPendingPosList ? 'Ocultar' : 'Ver detalle'}
              </button>
            </div>
          </div>

          {showPendingPosList && (
            <div className="divide-y divide-amber-200/70 bg-white/80">
              {pendingPosMovements.map((mv) => (
                <div
                  key={mv.id}
                  className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{mv.description}</p>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[11px] text-slate-500">
                      <span className="font-semibold text-amber-800 inline-flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        Acredita: {formatScheduledSettlementVenezuela(mv.scheduledSettlementAt)}
                      </span>
                      <span>· {mv.accountName}</span>
                      <span>· {mv.category}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-extrabold font-mono text-slate-900 tabular-nums">
                        +{formatBs(mv.amountBs)}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                        ≈ {formatUSD(mv.amountUSD)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={settlingPendingId === mv.id}
                      onClick={() => void handleSettlePendingNow(mv)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                      title="Acreditar manualmente ahora si el banco ya depositó el dinero"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {settlingPendingId === mv.id ? 'Acreditando...' : 'Acreditar ahora'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. Bottom Section: Movimientos Recientes + Primary Action Button */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Movimientos Recientes de Tesorería
              </h2>
              <p className="text-xs text-slate-500">
                Historial unificado de ingresos, gastos operativos y pagos planificados
              </p>
            </div>
            <button
              type="button"
              onClick={() => openMovementModal('GASTO')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              Registrar Nuevo Gasto o Ingreso
            </button>
          </div>

          {/* Type Filters, Account Filter & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'Todos' },
                  { id: 'INGRESO', label: 'Ingresos' },
                  { id: 'GASTO', label: 'Gastos' },
                  { id: 'PAGO_PLANIFICADO', label: 'Pagos Planificados' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMovementTypeFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    movementTypeFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                value={movementAccountFilter}
                onChange={(e) => setMovementAccountFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                <option value="ALL">Todas las cuentas</option>
                {treasuryAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  placeholder="Buscar movimiento..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>
          </div>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="py-10 px-6 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-800">
              No hay movimientos registrados con este filtro
            </p>
            <p className="text-xs text-slate-500">
              Registra un ingreso o gasto desde el botón principal para actualizar tus saldos en tiempo real.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">Fecha / Folio</th>
                  <th className="py-3 px-3 whitespace-nowrap">Tipo</th>
                  <th className="py-3 px-3">Concepto y Categoría</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cuenta</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Monto</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMovements.map((mv) => {
                  const isIngreso = mv.type === 'INGRESO';
                  return (
                    <tr key={mv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-800 tabular-nums">
                          {mv.date}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {mv.movementNumber}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            isIngreso
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : mv.type === 'PAGO_PLANIFICADO'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isIngreso ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" />
                          )}
                          {isIngreso
                            ? 'Ingreso'
                            : mv.type === 'PAGO_PLANIFICADO'
                              ? 'Pago Planificado'
                              : 'Gasto'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-slate-900">{mv.description}</p>
                          {isAutoPosMovement(mv) && (
                            <>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200">
                                Auto-POS
                              </span>
                              {mv.reconciliationStatus && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    mv.reconciliationStatus === 'CONCILIADO'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {mv.reconciliationStatus === 'CONCILIADO'
                                    ? 'Conciliado'
                                    : 'Pend. conciliar'}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {mv.category}
                          {mv.reference ? ` · Ref: ${mv.reference}` : ''}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-xs font-medium text-slate-700">
                          {mv.accountName}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <p
                          className={`font-bold font-mono tabular-nums ${
                            isIngreso ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isIngreso ? '+' : '-'}
                          {formatUSD(mv.amountUSD)}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatBs(mv.amountBs)}
                        </p>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isAutoPosMovement(mv) && (
                            <button
                              type="button"
                              onClick={() => openReconcileMovementModal(mv)}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer transition-colors"
                              title="Ajustar monto real en Bs. y conciliar con estado de cuenta bancario"
                            >
                              {mv.reconciliationStatus === 'CONCILIADO' ? 'Ajustar Bs.' : 'Conciliar'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditMovementModal(mv)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer transition-colors"
                            title="Editar movimiento (cambiar banco/cuenta, monto, tipo, fecha o concepto)"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteTreasuryMovement(mv.id, true);
                              showBanner(
                                'info',
                                `Movimiento ${mv.movementNumber} eliminado y saldo revertido.`
                              );
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                            title="Eliminar movimiento y revertir saldo de cuenta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
        </>
      )}

      {/* Modal: Create / Edit Treasury Account */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingAccount ? 'Editar Cuenta de Tesorería' : 'Nueva Cuenta de Tesorería'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAccountModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="p-5 space-y-4 text-xs">
              {accError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {accError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nombre de la Cuenta *
                </label>
                <input
                  type="text"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ej: Banco Mercantil Bs, Caja USD, Binance USDT"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tipo / Grupo
                  </label>
                  <select
                    value={accGroup}
                    onChange={(e) => setAccGroup(e.target.value as TreasuryAccountGroup)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  >
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="BANCO_NACIONAL">Bancos Nacionales</option>
                    <option value="BILLETERA_DIVISAS">Billeteras / Divisas</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Moneda de la Cuenta
                  </label>
                  <select
                    value={accCurrency}
                    onChange={(e) =>
                      setAccCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  >
                    <option value="USD">Dólares ($ USD)</option>
                    <option value="BS">Bolívares (Bs.)</option>
                    <option value="USDT">USDT (Cripto)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Saldo Actual en {accCurrency} *
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={accNativeBalance}
                  onChange={(e) => setAccNativeBalance(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                {accCurrency === 'BS' && Number(accNativeBalance) > 0 && (
                  <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    Equivalente BCV: {formatUSD((Number(accNativeBalance) || 0) / bcvRate)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Banco / Plataforma
                  </label>
                  <input
                    type="text"
                    value={accInstitution}
                    onChange={(e) => setAccInstitution(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Últimos dígitos / Ref
                  </label>
                  <input
                    type="text"
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value)}
                    placeholder="Ej: *4512"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAccountModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  {editingAccount ? 'Guardar Cambios' : 'Crear Cuenta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Commitment */}
      {isCommitmentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {editingCommitment ? 'Editar Compromiso de Pago' : 'Planificar Pago o Gasto Fijo'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCommitmentModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCommitment}
              className="p-5 space-y-4 text-xs overflow-y-auto"
            >
              {cmtError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {cmtError}
                </div>
              )}

              {!editingCommitment && (
                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-2.5 space-y-1.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-900">
                    Plantillas rápidas Banesco POS (Auto-POS)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyAutoPosPreset('DAILY_POSNATIVA')}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CreditCard className="w-3 h-3 text-amber-700" />
                      Diario: SERV MTTO POSNATIVA ($0.85)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAutoPosPreset('MONTHLY_BANESCO')}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-blue-200 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Building2 className="w-3 h-3 text-blue-700" />
                      Mensual: POS Banesco
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Concepto / Descripción *
                </label>
                <input
                  type="text"
                  value={cmtTitle}
                  onChange={(e) => setCmtTitle(e.target.value)}
                  placeholder="Ej: Alquiler local, Quincena mecánico, Factura repuestos"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-semibold text-slate-700">
                      Categoría
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowInlineNewCmtCat((prev) => !prev);
                        setInlineNewCmtCatName('');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{showInlineNewCmtCat ? 'Cancelar' : 'Nueva categoría'}</span>
                    </button>
                  </div>
                  {!showInlineNewCmtCat ? (
                    <select
                      value={cmtCategory}
                      onChange={(e) =>
                        setCmtCategory(e.target.value as TreasuryCommitmentCategory)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    >
                      {commitmentCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={inlineNewCmtCatName}
                        onChange={(e) => setInlineNewCmtCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleInlineAddCommitmentCategory();
                          }
                        }}
                        placeholder="Ej: Impuestos, Alquiler, Préstamos..."
                        autoFocus
                        className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-amber-400 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                      />
                      <button
                        type="button"
                        onClick={handleInlineAddCommitmentCategory}
                        className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Crear
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fecha Límite *
                  </label>
                  <input
                    type="date"
                    value={cmtDueDate}
                    onChange={(e) => setCmtDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {cmtCategory !== 'PROVEEDORES' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Trabajador asignado{' '}
                    <span className="text-slate-400 font-normal">
                      (opcional — permite descontar vales a su sueldo)
                    </span>
                  </label>
                  <input
                    type="text"
                    list="treasury-workers-list"
                    value={cmtWorkerName}
                    onChange={(e) => setCmtWorkerName(e.target.value)}
                    placeholder="Ej: Carlos Pérez, Mecánico, Cajero..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  {technicians.length > 0 && (
                    <datalist id="treasury-workers-list">
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.name} />
                      ))}
                    </datalist>
                  )}
                </div>
              )}

              {/* Frecuencia / Repetición Automática en Planificación del Mes */}
              <div className="rounded-xl bg-violet-50/70 border border-violet-200 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Repeat className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                    <span>Frecuencia de Pago Automática</span>
                  </label>
                  {cmtRecurrenceFreq !== 'UNICO' && (
                    <span className="text-[11px] font-bold text-violet-700">
                      Se agrega solo según fecha
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'UNICO', label: 'Pago Único' },
                      { id: 'DIARIO', label: 'Diario' },
                      { id: 'SEMANAL', label: 'Semanal' },
                      { id: 'QUINCENAL', label: 'Quincenal' },
                      { id: 'MENSUAL', label: 'Mensual' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCmtRecurrenceFreq(opt.id);
                        if (opt.id !== 'UNICO') {
                          setCmtRecurrenceActive(true);
                        }
                        if (opt.id === 'DIARIO' || opt.id === 'MENSUAL') {
                          if (!cmtAutoDeductAccountId) {
                            const posAcc = getDefaultBanescoPosAccount(treasuryAccounts);
                            if (posAcc) setCmtAutoDeductAccountId(posAcc.id);
                          }
                        } else {
                          setCmtAutoDeductOnOpen(false);
                        }
                      }}
                      className={`px-2 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        cmtRecurrenceFreq === opt.id
                          ? 'bg-violet-700 border-violet-700 text-white shadow-xs'
                          : 'bg-white border-violet-200 text-slate-700 hover:bg-violet-100/60'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {cmtRecurrenceFreq === 'SEMANAL' && (
                  <div className="space-y-1.5">
                    <label className="block font-semibold text-slate-700 text-[11px]">
                      Día de pago cada semana (ajusta automáticamente la fecha):
                    </label>
                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAY_OPTIONS.map((wd) => {
                        const selectedDay = getDayOfWeekYMD(cmtDueDate);
                        const isSelected = selectedDay === wd.day;
                        return (
                          <button
                            key={wd.day}
                            type="button"
                            onClick={() => {
                              const nextAligned = alignDateToNextWeekday(todayStr, wd.day);
                              setCmtDueDate(nextAligned);
                            }}
                            className={`py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900 border-slate-900 text-amber-400'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {wd.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {cmtRecurrenceFreq !== 'UNICO' && (
                  <div className="space-y-2.5">
                    {cmtRecurrenceFreq !== 'DIARIO' && (
                    <div className="space-y-1.5">
                      <label className="block font-semibold text-slate-700 text-[11px]">
                        ¿Cómo quieres que aparezca en la planificación del mes?
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCmtRecurrenceMode('PROGRESIVO')}
                          className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                            cmtRecurrenceMode === 'PROGRESIVO'
                              ? 'bg-white border-violet-500 ring-1 ring-violet-500/30'
                              : 'bg-white/60 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <span className="block font-bold text-slate-900 text-[11px]">
                            Progresivo (según fecha)
                          </span>
                          <span className="block text-[10px] text-slate-600 mt-0.5 leading-snug">
                            Va apareciendo semana a semana al llegar su fecha de pago o al marcarlo pagado.
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCmtRecurrenceMode('MES_COMPLETO')}
                          className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                            cmtRecurrenceMode === 'MES_COMPLETO'
                              ? 'bg-white border-violet-500 ring-1 ring-violet-500/30'
                              : 'bg-white/60 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <span className="block font-bold text-slate-900 text-[11px]">
                            Todas las fechas del mes
                          </span>
                          <span className="block text-[10px] text-slate-600 mt-0.5 leading-snug">
                            Agrega de una vez todas las semanas restantes del mes (y renueva al mes siguiente).
                          </span>
                        </button>
                      </div>
                    </div>
                    )}

                    {(cmtRecurrenceFreq === 'DIARIO' || cmtRecurrenceFreq === 'MENSUAL') && (
                      <div className="rounded-xl bg-white border border-amber-200 p-3 space-y-2.5">
                        <label className="flex items-start gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={cmtAutoDeductOnOpen}
                            onChange={(e) => {
                              setCmtAutoDeductOnOpen(e.target.checked);
                              if (e.target.checked) {
                                setCmtIsAutoPosCharge(true);
                                if (!cmtAutoDeductAccountId) {
                                  const posAcc = getDefaultBanescoPosAccount(treasuryAccounts);
                                  if (posAcc) setCmtAutoDeductAccountId(posAcc.id);
                                }
                              }
                            }}
                            className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                          />
                          <div>
                            <span className="block text-[11px] font-bold text-slate-900">
                              Descontar automáticamente al cargar/abrir la app o al corte ({cmtRecurrenceFreq === 'DIARIO' ? 'diario' : 'mensual'})
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              Se registra con etiqueta Auto-POS y sin duplicar si ya existe el cargo de esa fecha.
                            </span>
                          </div>
                        </label>

                        {cmtAutoDeductOnOpen && (
                          <div className="space-y-2 pt-1 border-t border-amber-100">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Cuenta bancaria vinculada *
                              </label>
                              <select
                                value={cmtAutoDeductAccountId}
                                onChange={(e) => setCmtAutoDeductAccountId(e.target.value)}
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                              >
                                <option value="">Auto (Banesco SMCC / POS Bs.)</option>
                                {treasuryAccounts
                                  .filter((a) => !a.isPersonalAccount)
                                  .map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.name} ({acc.currency})
                                    </option>
                                  ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setCmtAutoDeductMode('AUTO_DEDUCT')}
                                className={`text-left px-2.5 py-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                  cmtAutoDeductMode === 'AUTO_DEDUCT'
                                    ? 'bg-amber-50 border-amber-500 text-amber-950'
                                    : 'bg-slate-50 border-slate-200 text-slate-600'
                                }`}
                              >
                                Descontar automáticamente
                                <span className="block font-normal text-slate-500">
                                  Descuenta al abrir y avisa para conciliar Bs.
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setCmtAutoDeductMode('PENDIENTE_CONCILIAR')}
                                className={`text-left px-2.5 py-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                                  cmtAutoDeductMode === 'PENDIENTE_CONCILIAR'
                                    ? 'bg-blue-50 border-blue-500 text-blue-950'
                                    : 'bg-slate-50 border-slate-200 text-slate-600'
                                }`}
                              >
                                Pendiente de conciliar
                                <span className="block font-normal text-slate-500">
                                  Avisa al corte sin descontar hasta confirmar Bs.
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Preview of upcoming automatic dates */}
                    {(() => {
                      const upcoming = previewUpcomingRecurrenceDates(
                        cmtDueDate,
                        cmtRecurrenceFreq,
                        4
                      );
                      if (upcoming.length === 0) return null;
                      return (
                        <div className="bg-white border border-violet-200 rounded-lg px-3 py-2 text-[11px] text-slate-700">
                          <span className="font-semibold text-violet-900 block mb-0.5">
                            Próximas fechas automáticas:
                          </span>
                          <span className="font-mono text-slate-700">
                            {upcoming.map((d) => formatShortSpanishDate(d)).join('  ·  ')}
                          </span>
                        </div>
                      );
                    })()}

                    {editingCommitment && (
                      <div className="space-y-1.5 pt-0.5">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={cmtRecurrenceActive}
                            onChange={(e) => setCmtRecurrenceActive(e.target.checked)}
                            className="rounded border-violet-300 text-violet-700 focus:ring-violet-500"
                          />
                          <span className="text-[11px] font-semibold text-slate-700">
                            Mantener repetición automática activa para próximas fechas
                          </span>
                        </label>
                        {editingCommitment.recurrenceGroupId && cmtRecurrenceActive && (
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={cmtPropagateSeries}
                              onChange={(e) => setCmtPropagateSeries(e.target.checked)}
                              className="rounded border-violet-300 text-violet-700 focus:ring-violet-500"
                            />
                            <span className="text-[11px] font-semibold text-violet-800">
                              Aplicar sueldo/monto y cambios a los próximos pagos pendientes de esta serie
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Moneda del Compromiso: Efectivo Dólares vs Bolívares */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Moneda de Pago del Compromiso *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCmtPaymentCurrency('EFECTIVO_USD');
                      setCmtError('');
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border font-bold transition-all cursor-pointer ${
                      cmtPaymentCurrency === 'EFECTIVO_USD'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-1 ring-emerald-500/30'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Banknote className="w-4 h-4 shrink-0" />
                    Efectivo Dólares ($)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCmtPaymentCurrency('BS');
                      setCmtError('');
                      if (!cmtAppliedRate) {
                        handleSelectCmtRateType(cmtRateType);
                      }
                    }}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border font-bold transition-all cursor-pointer ${
                      cmtPaymentCurrency === 'BS'
                        ? 'bg-blue-50 border-blue-500 text-blue-800 ring-1 ring-blue-500/30'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-4 h-4 shrink-0" />
                    En Bolívares (Bs)
                  </button>
                </div>
              </div>

              {/* Selector de Tasa cuando el compromiso es en Bolívares */}
              {cmtPaymentCurrency === 'BS' && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      ¿A qué tasa se calcula el pago en Bs? *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['BCV', 'EURO', 'USDT'] as TreasuryCommitmentRateType[]).map((rt) => {
                        const meta = COMMITMENT_RATE_META[rt];
                        const isSelected = cmtRateType === rt;
                        return (
                          <button
                            key={rt}
                            type="button"
                            onClick={() => handleSelectCmtRateType(rt)}
                            className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-semibold text-slate-700">
                        Valor {COMMITMENT_RATE_META[cmtRateType].label} (Bs / $) *
                      </label>
                      {cmtRateType === 'EURO' && (
                        <button
                          type="button"
                          onClick={() => void fetchEuroRateInto('form')}
                          disabled={isFetchingEuroRate}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${isFetchingEuroRate ? 'animate-spin' : ''}`}
                          />
                          {isFetchingEuroRate ? 'Consultando...' : 'Consultar Euro BCV'}
                        </button>
                      )}
                      {cmtRateType === 'BCV' && (
                        <button
                          type="button"
                          onClick={() => setCmtAppliedRate(bcvRate.toFixed(2))}
                          className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                        >
                          BCV actual: {bcvRate.toFixed(2)}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={cmtAppliedRate}
                      onChange={(e) => setCmtAppliedRate(e.target.value)}
                      placeholder={
                        cmtRateType === 'USDT'
                          ? 'Ej: 95.50'
                          : cmtRateType === 'EURO'
                            ? 'Ej: 88.20'
                            : bcvRate.toFixed(2)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                    {euroFetchHint && cmtRateType === 'EURO' && (
                      <p className="text-[10px] text-violet-700 mt-1">{euroFetchHint}</p>
                    )}
                  </div>
                </div>
              )}

              {cmtPaymentCurrency === 'BS' && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCmtIsFixedBsAmount(false)}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      !cmtIsFixedBsAmount
                        ? 'bg-blue-50 border-blue-500 text-blue-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Indexado en USD (BCV del día)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCmtIsFixedBsAmount(true);
                      if (!cmtFixedAmountBs && Number(cmtAmountUSD) > 0 && Number(cmtAppliedRate) > 0) {
                        setCmtFixedAmountBs(((Number(cmtAmountUSD) || 0) * (Number(cmtAppliedRate) || 0)).toFixed(2));
                      }
                    }}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      cmtIsFixedBsAmount
                        ? 'bg-blue-50 border-blue-500 text-blue-900'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Monto fijo en Bs.
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  {cmtPaymentCurrency === 'BS' && cmtIsFixedBsAmount ? (
                    <>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Monto fijo (Bs.) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={cmtFixedAmountBs}
                        onChange={(e) => {
                          setCmtFixedAmountBs(e.target.value);
                          const val = parseFloat(e.target.value);
                          const rate = parseFloat(cmtAppliedRate) || bcvRate || 1;
                          if (val > 0 && rate > 0) {
                            setCmtAmountUSD((val / rate).toFixed(2));
                          }
                        }}
                        placeholder="807.56"
                        className="w-full px-3 py-2 rounded-xl border border-blue-300 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                      {Number(cmtFixedAmountBs) > 0 && Number(cmtAppliedRate) > 0 && (
                        <p className="text-[11px] text-blue-700 mt-1 font-mono font-bold tabular-nums">
                          Ref. {formatUSD((Number(cmtFixedAmountBs) || 0) / (Number(cmtAppliedRate) || 1))}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Monto a Pagar (USD) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={cmtAmountUSD}
                        onChange={(e) => setCmtAmountUSD(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {cmtPaymentCurrency === 'EFECTIVO_USD' ? (
                        <p className="text-[10px] text-emerald-700 mt-1 font-medium">
                          Se paga en efectivo dólares ($)
                        </p>
                      ) : Number(cmtAmountUSD) > 0 && Number(cmtAppliedRate) > 0 ? (
                        <p className="text-[11px] text-blue-700 mt-1 font-mono font-bold tabular-nums">
                          {formatBs((Number(cmtAmountUSD) || 0) * (Number(cmtAppliedRate) || 0))}
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-400 mt-1">
                          Ingresa monto y tasa para calcular en Bs
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Monto Apartado (USD)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={cmtReservedUSD}
                    onChange={(e) => setCmtReservedUSD(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notas adicionales
                </label>
                <input
                  type="text"
                  value={cmtNotes}
                  onChange={(e) => setCmtNotes(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCommitmentModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  {editingCommitment ? 'Guardar Cambios' : 'Guardar Planificación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Mark Commitment as Paid (deducting from a specific account) */}
      {payingCommitment && (() => {
        const isBsPay = payingCommitment.paymentCurrency === 'BS';
        const parsedPayRate = parseFloat(payAppliedRate) || 0;
        const payRateMeta = COMMITMENT_RATE_META[payRateType];
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
                <h3 className="text-base font-bold text-slate-900">
                  Confirmar Pago desde Cuenta
                </h3>
                <button
                  type="button"
                  onClick={() => setPayingCommitment(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleConfirmPayCommitment}
                className="p-5 space-y-4 text-xs overflow-y-auto"
              >
                {payError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                    {payError}
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900">{payingCommitment.title}</p>
                    {isBsPay ? (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${payRateMeta.badgeClass}`}
                      >
                        Bs · {payRateMeta.label}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 shrink-0">
                        Efectivo USD ($)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                    <span className="text-slate-500">Monto a descontar:</span>
                    <div className="text-right">
                      <span className="text-sm font-bold text-slate-900 font-mono tabular-nums block">
                        {formatUSD(payingCommitment.amountUSD)}
                      </span>
                      {isBsPay ? (
                        <span className="text-[11px] text-blue-700 font-mono font-bold tabular-nums">
                          {parsedPayRate > 0
                            ? `${formatBs(payingCommitment.amountUSD * parsedPayRate)} (${payRateMeta.shortLabel} ${parsedPayRate.toFixed(2)})`
                            : 'Define la tasa para ver en Bs'}
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          Pago en Efectivo Dólares ($)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isBsPay && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                    <label className="block font-semibold text-slate-700">
                      Tasa aplicada al momento del pago
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['BCV', 'EURO', 'USDT'] as TreasuryCommitmentRateType[]).map((rt) => (
                        <button
                          key={rt}
                          type="button"
                          onClick={() => handleSelectPayRateType(rt)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                            payRateType === rt
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {COMMITMENT_RATE_META[rt].label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={payAppliedRate}
                        onChange={(e) => setPayAppliedRate(e.target.value)}
                        placeholder="Tasa Bs / $"
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                      {payRateType === 'EURO' && (
                        <button
                          type="button"
                          onClick={() => void fetchEuroRateInto('pay')}
                          disabled={isFetchingPayEuroRate}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-violet-200 bg-violet-50 text-violet-700 font-semibold hover:bg-violet-100 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${isFetchingPayEuroRate ? 'animate-spin' : ''}`}
                          />
                          Euro BCV
                        </button>
                      )}
                      {payRateType === 'BCV' && (
                        <button
                          type="button"
                          onClick={() => setPayAppliedRate(bcvRate.toFixed(2))}
                          className="px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                        >
                          BCV: {bcvRate.toFixed(2)}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cuenta de origen del pago *
                  </label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  >
                    {treasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} — Saldo: {formatNativeBalance(acc.currency, acc.nativeBalance)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Fecha de pago
                    </label>
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Referencia / Recibo
                    </label>
                    <input
                      type="text"
                      value={payReference}
                      onChange={(e) => setPayReference(e.target.value)}
                      placeholder="Ej: 882190"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                </div>

                {payingCommitment.category !== 'PROVEEDORES' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={paySyncExpense}
                      onChange={(e) => setPaySyncExpense(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span className="text-slate-700 font-medium">
                      Registrar también en Gastos del Negocio
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayingCommitment(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Confirmar y Descontar
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal: Allocate Reserve Amount for Monthly Coverage */}
      {reservingCommitment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-sm shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Apartar para Cobertura
              </h3>
              <button
                type="button"
                onClick={() => setReservingCommitment(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = parseFloat(reserveInput || '0');
                const clean = isNaN(val)
                  ? 0
                  : Math.min(reservingCommitment.amountUSD, Math.max(0, val));
                updateTreasuryCommitment(reservingCommitment.id, {
                  reservedUSD: Math.round(clean * 100) / 100,
                });
                showBanner(
                  'success',
                  `Reserva actualizada a ${formatUSD(clean)} para "${reservingCommitment.title}".`
                );
                setReservingCommitment(null);
              }}
              className="p-5 space-y-4 text-xs"
            >
              <p className="text-slate-600">
                Compromiso: <span className="font-bold text-slate-900">{reservingCommitment.title}</span>{' '}
                ({formatUSD(reservingCommitment.amountUSD)})
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Monto ya apartado (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max={reservingCommitment.amountUSD}
                  value={reserveInput}
                  onChange={(e) => setReserveInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReserveInput(String(reservingCommitment.amountUSD))}
                  className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                >
                  Apartar 100%
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setReservingCommitment(null)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register New Expense, Income or USDT Purchase */}
      {isMovementModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {movType === 'COMPRA_USDT'
                  ? 'Ingresar USDT (Compra desde Tesorería)'
                  : movType === 'VENTA_USDT'
                    ? 'Vender USDT (Abonar a Cuenta de Tesorería)'
                    : 'Registrar Nuevo Gasto o Ingreso'}
              </h3>
              <button
                type="button"
                onClick={() => setIsMovementModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMovement} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {movError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {movError}
                </div>
              )}

              {/* Toggle Type: GASTO vs INGRESO vs COMPRAR USDT vs VENDER USDT */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setMovType('GASTO');
                    setMovCategory(expenseCategories[0] || 'Servicios Básicos');
                    setShowInlineNewMovCat(false);
                    setInlineNewMovCatName('');
                    setMovError('');
                  }}
                  className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    movType === 'GASTO'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMovType('INGRESO');
                    setMovCategory(incomeCategories[0] || 'Ingreso de Ventas / Caja');
                    setMovIsSalaryAdvance(false);
                    setMovLinkedCommitmentId('');
                    setShowInlineNewMovCat(false);
                    setInlineNewMovCatName('');
                    setMovError('');
                  }}
                  className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    movType === 'INGRESO'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ingreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMovType('COMPRA_USDT');
                    setMovError('');
                    if (!usdtTargetAccountId || !usdtSourceAccountId) {
                      prepareUsdtPurchaseDefaults(treasuryAccounts);
                    }
                  }}
                  className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    movType === 'COMPRA_USDT'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ingresar USDT</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMovType('VENTA_USDT');
                    setMovError('');
                    if (!usdtSaleSourceAccountId || !usdtSaleTargetAccountId) {
                      prepareUsdtSaleDefaults(treasuryAccounts);
                    }
                  }}
                  className={`py-2 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    movType === 'VENTA_USDT'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Vender USDT</span>
                </button>
              </div>

              {movType === 'COMPRA_USDT' ? (
                <>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 leading-relaxed">
                    Registra cuántos <strong>Bolívares gastaste</strong>, de <strong>qué cuenta de tesorería</strong> salió el pago y cuántos <strong>USDT compraste</strong>. El monto en Bs se descontará automáticamente de esa cuenta y los USDT se sumarán a tu billetera.
                  </div>

                  {/* Destination USDT Wallet */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Billetera USDT destino *
                      </label>
                      {usdtWalletAccounts.length === 0 ? (
                        <button
                          type="button"
                          onClick={handleQuickCreateBinanceWallet}
                          className="w-full px-3 py-2 rounded-xl border border-dashed border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Crear billetera Binance USDT</span>
                        </button>
                      ) : (
                        <select
                          value={usdtTargetAccountId}
                          onChange={(e) => {
                            const nextTargetId = e.target.value;
                            setUsdtTargetAccountId(nextTargetId);
                            if (usdtSourceAccountId === nextTargetId) {
                              const alt = treasuryAccounts.find((a) => a.id !== nextTargetId);
                              setUsdtSourceAccountId(alt?.id || '');
                            }
                            if (movError) setMovError('');
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                        >
                          {usdtWalletAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({formatNativeBalance(acc.currency, acc.nativeBalance)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Fecha de compra *
                      </label>
                      <input
                        type="date"
                        value={usdtDate}
                        onChange={(e) => setUsdtDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                  </div>

                  {/* Source Account to Deduct From */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ¿De qué cuenta gastaste el dinero? (Descuenta Tesorería) *
                    </label>
                    <select
                      value={usdtSourceAccountId}
                      onChange={(e) => {
                        setUsdtSourceAccountId(e.target.value);
                        if (movError) setMovError('');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    >
                      <option value="">-- Selecciona la cuenta de donde pagaste --</option>
                      {usdtSourceCandidates.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          [{ACCOUNT_GROUP_META[acc.group].shortLabel}] {acc.name} — Saldo:{' '}
                          {formatNativeBalance(acc.currency, acc.nativeBalance)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Exact Bs Spent & USDT Purchased */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        ¿Cuántos Bolívares gastaste? (Bs.) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-rose-600">
                          Bs.
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={usdtSpentBsInput}
                          onChange={(e) => {
                            setUsdtSpentBsInput(e.target.value);
                            if (movError) setMovError('');
                          }}
                          placeholder="Ej: 45000.00"
                          className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        ¿Cuántos USDT compraste? (USDT) *
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={usdtPurchasedInput}
                          onChange={(e) => {
                            setUsdtPurchasedInput(e.target.value);
                            if (movError) setMovError('');
                          }}
                          placeholder="Ej: 50.00"
                          className="w-full pl-3 pr-14 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-emerald-700">
                          USDT
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Live Treasury Impact Preview */}
                  {(usdtPurchasePreview.validSpentBs > 0 || usdtPurchasePreview.validUsdt > 0) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Resumen del Movimiento en Tesorería
                        </span>
                        {usdtPurchasePreview.effectiveRate > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-200 text-amber-950 font-mono font-bold text-[11px] tabular-nums">
                            Tasa real: Bs.{' '}
                            {usdtPurchasePreview.effectiveRate.toLocaleString('es-VE', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            / USDT
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                        {/* Deduction card */}
                        <div className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-rose-700 uppercase">
                            Se descuenta de:
                          </p>
                          <p className="font-bold text-slate-900 truncate">
                            {usdtPurchasePreview.sourceAcc?.name || 'Selecciona una cuenta'}
                          </p>
                          {usdtPurchasePreview.sourceAcc && usdtPurchasePreview.validSpentBs > 0 && (
                            <>
                              <p className="font-mono font-bold text-rose-600 tabular-nums">
                                -{' '}
                                {usdtPurchasePreview.sourceAcc.currency === 'BS'
                                  ? formatBs(usdtPurchasePreview.validSpentBs)
                                  : formatNativeBalance(
                                      usdtPurchasePreview.sourceAcc.currency,
                                      usdtPurchasePreview.sourceDeductNative
                                    )}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                Nuevo saldo:{' '}
                                <span
                                  className={
                                    usdtPurchasePreview.sourceNextNative < 0
                                      ? 'font-bold text-rose-600'
                                      : 'font-bold text-slate-800'
                                  }
                                >
                                  {formatNativeBalance(
                                    usdtPurchasePreview.sourceAcc.currency,
                                    usdtPurchasePreview.sourceNextNative
                                  )}
                                </span>
                              </p>
                            </>
                          )}
                        </div>

                        {/* Credit card */}
                        <div className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-emerald-700 uppercase">
                            Ingresa a billetera:
                          </p>
                          <p className="font-bold text-slate-900 truncate">
                            {usdtPurchasePreview.targetAcc?.name || 'Selecciona billetera USDT'}
                          </p>
                          {usdtPurchasePreview.targetAcc && usdtPurchasePreview.validUsdt > 0 && (
                            <>
                              <p className="font-mono font-bold text-emerald-600 tabular-nums">
                                +{' '}
                                {usdtPurchasePreview.validUsdt.toLocaleString('es-VE', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}{' '}
                                USDT
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                Nuevo saldo:{' '}
                                <span className="font-bold text-emerald-700">
                                  {formatNativeBalance(
                                    usdtPurchasePreview.targetAcc.currency,
                                    usdtPurchasePreview.targetNextNative
                                  )}
                                </span>
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      {usdtPurchasePreview.exceedsSourceBalance && usdtPurchasePreview.sourceAcc && (
                        <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            El gasto ingresado supera el saldo actual de{' '}
                            <strong>{usdtPurchasePreview.sourceAcc.name}</strong>. Puedes continuar
                            y la cuenta quedará en saldo negativo hasta que registres ingresos o ajustes su saldo.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reference & Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Referencia / Orden P2P
                      </label>
                      <input
                        type="text"
                        value={usdtReference}
                        onChange={(e) => setUsdtReference(e.target.value)}
                        placeholder="Ej: Pago Móvil #4829 / Binance P2P"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Notas (opcional)
                      </label>
                      <input
                        type="text"
                        value={usdtNotes}
                        onChange={(e) => setUsdtNotes(e.target.value)}
                        placeholder="Ej: Compra para pago a proveedor"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsMovementModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>Confirmar Ingreso USDT</span>
                    </button>
                  </div>
                </>
              ) : movType === 'VENTA_USDT' ? (
                <>
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-[11px] text-teal-950 leading-relaxed">
                    Registra cuántos <strong>USDT vendiste</strong> desde tu cuenta Binance, selecciona <strong>a qué cuenta de tesorería cayó el dinero</strong> e ingresa el monto recibido. Los USDT se descontarán de Binance y el dinero se sumará automáticamente a esa cuenta.
                  </div>

                  {/* Source Binance / USDT Wallet + Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Billetera USDT origen *
                      </label>
                      {usdtWalletAccounts.length === 0 ? (
                        <button
                          type="button"
                          onClick={handleQuickCreateBinanceWallet}
                          className="w-full px-3 py-2 rounded-xl border border-dashed border-teal-400 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Crear billetera Binance USDT</span>
                        </button>
                      ) : (
                        <select
                          value={usdtSaleSourceAccountId}
                          onChange={(e) => {
                            const nextSourceId = e.target.value;
                            setUsdtSaleSourceAccountId(nextSourceId);
                            if (usdtSaleTargetAccountId === nextSourceId) {
                              const alt = treasuryAccounts.find((a) => a.id !== nextSourceId);
                              setUsdtSaleTargetAccountId(alt?.id || '');
                            }
                            if (movError) setMovError('');
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                        >
                          {usdtWalletAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({formatNativeBalance(acc.currency, acc.nativeBalance)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Fecha de venta *
                      </label>
                      <input
                        type="date"
                        value={usdtSaleDate}
                        onChange={(e) => setUsdtSaleDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      />
                    </div>
                  </div>

                  {/* Destination Account Where Money Landed */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ¿A qué cuenta cayó el dinero? (Suma a Tesorería) *
                    </label>
                    <select
                      value={usdtSaleTargetAccountId}
                      onChange={(e) => {
                        setUsdtSaleTargetAccountId(e.target.value);
                        if (movError) setMovError('');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                    >
                      <option value="">-- Selecciona la cuenta a la que cayó el pago --</option>
                      {usdtSaleTargetCandidates.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          [{ACCOUNT_GROUP_META[acc.group].shortLabel}] {acc.name} — Saldo:{' '}
                          {formatNativeBalance(acc.currency, acc.nativeBalance)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* USDT Sold & Exact Amount Received */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block font-semibold text-slate-700">
                          ¿Cuántos USDT vendiste? *
                        </label>
                        {usdtSalePreview.sourceAcc &&
                          (Number(usdtSalePreview.sourceAcc.nativeBalance) || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setUsdtSoldInput(
                                  String(
                                    Math.round(
                                      (Number(usdtSalePreview.sourceAcc?.nativeBalance) || 0) * 100
                                    ) / 100
                                  )
                                );
                                if (movError) setMovError('');
                              }}
                              className="text-[10px] font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                            >
                              Usar todo
                            </button>
                          )}
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={usdtSoldInput}
                          onChange={(e) => {
                            setUsdtSoldInput(e.target.value);
                            if (movError) setMovError('');
                          }}
                          placeholder="Ej: 50.00"
                          className="w-full pl-3 pr-14 py-2.5 rounded-xl border border-rose-200 bg-rose-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-rose-600">
                          USDT
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {usdtSalePreview.receivedCurrency === 'BS'
                          ? '¿Cuántos Bolívares cayeron? (Bs.) *'
                          : '¿Cuántos Dólares cayeron? ($) *'}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-emerald-700">
                          {usdtSalePreview.receivedCurrency === 'BS' ? 'Bs.' : '$'}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={usdtReceivedInput}
                          onChange={(e) => {
                            setUsdtReceivedInput(e.target.value);
                            if (movError) setMovError('');
                          }}
                          placeholder={
                            usdtSalePreview.receivedCurrency === 'BS' ? 'Ej: 46500.00' : 'Ej: 50.00'
                          }
                          className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Live Treasury Impact Preview */}
                  {(usdtSalePreview.validSoldUsdt > 0 || usdtSalePreview.validReceived > 0) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                          Resumen de la Venta en Tesorería
                        </span>
                        {usdtSalePreview.effectiveRate > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-teal-100 border border-teal-200 text-teal-950 font-mono font-bold text-[11px] tabular-nums">
                            Tasa real: Bs.{' '}
                            {usdtSalePreview.effectiveRate.toLocaleString('es-VE', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}{' '}
                            / USDT
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                        {/* Deduction card */}
                        <div className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-rose-700 uppercase">
                            Sale de billetera:
                          </p>
                          <p className="font-bold text-slate-900 truncate">
                            {usdtSalePreview.sourceAcc?.name || 'Selecciona billetera USDT'}
                          </p>
                          {usdtSalePreview.sourceAcc && usdtSalePreview.validSoldUsdt > 0 && (
                            <>
                              <p className="font-mono font-bold text-rose-600 tabular-nums">
                                -{' '}
                                {usdtSalePreview.validSoldUsdt.toLocaleString('es-VE', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}{' '}
                                USDT
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                Nuevo saldo:{' '}
                                <span
                                  className={
                                    usdtSalePreview.sourceNextNative < 0
                                      ? 'font-bold text-rose-600'
                                      : 'font-bold text-slate-800'
                                  }
                                >
                                  {formatNativeBalance(
                                    usdtSalePreview.sourceAcc.currency,
                                    usdtSalePreview.sourceNextNative
                                  )}
                                </span>
                              </p>
                            </>
                          )}
                        </div>

                        {/* Credit card */}
                        <div className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                          <p className="text-[10px] font-bold text-emerald-700 uppercase">
                            Cae en cuenta:
                          </p>
                          <p className="font-bold text-slate-900 truncate">
                            {usdtSalePreview.targetAcc?.name || 'Selecciona cuenta destino'}
                          </p>
                          {usdtSalePreview.targetAcc && usdtSalePreview.validReceived > 0 && (
                            <>
                              <p className="font-mono font-bold text-emerald-600 tabular-nums">
                                +{' '}
                                {usdtSalePreview.receivedCurrency === 'BS'
                                  ? formatBs(usdtSalePreview.validReceived)
                                  : formatUSD(usdtSalePreview.validReceived)}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                                Nuevo saldo:{' '}
                                <span className="font-bold text-emerald-700">
                                  {formatNativeBalance(
                                    usdtSalePreview.targetAcc.currency,
                                    usdtSalePreview.targetNextNative
                                  )}
                                </span>
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      {usdtSalePreview.exceedsSourceBalance && usdtSalePreview.sourceAcc && (
                        <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            El monto vendido supera el saldo actual registrado en{' '}
                            <strong>{usdtSalePreview.sourceAcc.name}</strong>. Puedes continuar y la
                            billetera quedará en saldo negativo hasta que registres ingresos o ajustes su saldo.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reference & Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Referencia / Orden P2P
                      </label>
                      <input
                        type="text"
                        value={usdtSaleReference}
                        onChange={(e) => setUsdtSaleReference(e.target.value)}
                        placeholder="Ej: Binance P2P #8421 / Pago Móvil"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Notas (opcional)
                      </label>
                      <input
                        type="text"
                        value={usdtSaleNotes}
                        onChange={(e) => setUsdtSaleNotes(e.target.value)}
                        placeholder="Ej: Venta P2P para pago de gastos"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsMovementModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Confirmar Venta USDT</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {movType === 'GASTO' && (
                    <div className="space-y-2">
                      <label className="block font-semibold text-slate-700">
                        ¿Cómo se pagó el gasto? *
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {(
                          [
                            { key: 'PAGO_MOVIL', label: 'Pago Móvil', icon: Smartphone },
                            { key: 'TRANSFERENCIA', label: 'Transferencia', icon: Landmark },
                            { key: 'TARJETA', label: 'Tarjeta', icon: CreditCard },
                            { key: 'EFECTIVO_USD', label: 'Efectivo Dólares', icon: DollarSign },
                            { key: 'EFECTIVO_BS', label: 'Efectivo Bs', icon: Banknote },
                            { key: 'USDT', label: 'USDT', icon: Coins },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const active = movPaymentKey === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => handleSelectMovPaymentMethod(opt.key)}
                              className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <Icon
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  active ? 'text-amber-400' : 'text-slate-500'
                                }`}
                              />
                              <span className="truncate">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Cuenta afectada *
                      </label>
                      <select
                        value={movAccountId}
                        onChange={(e) => handleMovementAccountChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      >
                        {treasuryAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({formatNativeBalance(acc.currency, acc.nativeBalance)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Fecha *
                      </label>
                      <input
                        type="date"
                        value={movDate}
                        onChange={(e) => setMovDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block font-semibold text-slate-700">
                          Categoría
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowInlineNewMovCat((prev) => !prev);
                            setInlineNewMovCatName('');
                          }}
                          className="text-[11px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{showInlineNewMovCat ? 'Cancelar' : 'Nueva categoría'}</span>
                        </button>
                      </div>
                      {showInlineNewMovCat ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={inlineNewMovCatName}
                            onChange={(e) => setInlineNewMovCatName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleInlineAddMovementCategory();
                              }
                            }}
                            placeholder={
                              movType === 'INGRESO'
                                ? 'Ej: Comisión, Alquiler, Venta Especial...'
                                : 'Ej: Combustible, Fletes, Herramientas...'
                            }
                            autoFocus
                            className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-amber-400 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                          <button
                            type="button"
                            onClick={handleInlineAddMovementCategory}
                            className="px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Crear
                          </button>
                        </div>
                      ) : movType === 'GASTO' ? (
                        <select
                          value={movCategory}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            setMovCategory(nextCat);
                            const low = nextCat.toLowerCase();
                            if ((low.includes('vale') || low.includes('adelanto')) && !movIsSalaryAdvance) {
                              setMovIsSalaryAdvance(true);
                              if (!movLinkedCommitmentId && pendingWorkerCommitments.length > 0) {
                                handleSelectMovSalaryCommitment(pendingWorkerCommitments[0].id);
                              }
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        >
                          {expenseCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={movCategory}
                          onChange={(e) => setMovCategory(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        >
                          {incomeCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Monto ({movInputCurrency}) *
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={movAmountInput}
                          onChange={(e) => setMovAmountInput(e.target.value)}
                          placeholder="0.00"
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                        <select
                          value={movInputCurrency}
                          onChange={(e) =>
                            setMovInputCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                          }
                          className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white font-mono font-semibold"
                        >
                          <option value="USD">USD</option>
                          <option value="BS">BS</option>
                          <option value="USDT">USDT</option>
                        </select>
                      </div>
                      {selectedMovementPreviewUSD > 0 && (
                        <p className="text-[10px] text-slate-500 mt-1 font-mono tabular-nums">
                          Equivalente: {formatUSD(selectedMovementPreviewUSD)} ·{' '}
                          {formatBs(selectedMovementPreviewUSD * bcvRate)}
                        </p>
                      )}
                    </div>
                  </div>

                  {movType === 'GASTO' && movPaymentKey === 'PAGO_MOVIL' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2.5">
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={movIncludeBankCommission}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setMovIncludeBankCommission(checked);
                            if (checked && !movBankCommissionInput) {
                              setMovBankCommissionMode('PERCENT');
                              setMovBankCommissionInput('0.3');
                            }
                          }}
                          className="mt-0.5 w-4 h-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="block font-bold text-amber-950 text-xs">
                            Descontar también la comisión del banco (Pago Móvil)
                          </span>
                          <span className="block text-[10px] text-amber-800/90 mt-0.5">
                            Se debitará de la misma cuenta bancaria como un movimiento vinculado de Comisión Bancaria.
                          </span>
                        </div>
                      </label>

                      {movIncludeBankCommission && (
                        <div className="space-y-2 pt-1 border-t border-amber-200/80">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {['0.3', '0.5', '1', '1.5'].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => {
                                    setMovBankCommissionMode('PERCENT');
                                    setMovBankCommissionInput(pct);
                                  }}
                                  className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer font-mono ${
                                    movBankCommissionMode === 'PERCENT' &&
                                    movBankCommissionInput === pct
                                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                                      : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100/70'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white border border-amber-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setMovBankCommissionMode('PERCENT');
                                  setMovBankCommissionInput('0.3');
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                                  movBankCommissionMode === 'PERCENT'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Porcentaje (%)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMovBankCommissionMode('AMOUNT');
                                  setMovBankCommissionInput('');
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                                  movBankCommissionMode === 'AMOUNT'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Monto (Bs.)
                              </button>
                            </div>
                          </div>

                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={movBankCommissionInput}
                              onChange={(e) => setMovBankCommissionInput(e.target.value)}
                              placeholder={
                                movBankCommissionMode === 'PERCENT'
                                  ? 'Ej: 0.3 (0.3% interbancario)'
                                  : 'Ej: 285.00 Bs.'
                              }
                              className="w-full pl-3 pr-12 py-2 rounded-xl border border-amber-300 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-amber-700">
                              {movBankCommissionMode === 'PERCENT' ? '%' : 'Bs.'}
                            </span>
                          </div>

                          {movBankCommissionPreview.bs > 0 ? (
                            <p className="text-[10px] font-mono font-semibold text-amber-950 flex flex-wrap items-center justify-between gap-1">
                              <span>
                                Comisión a descontar:{' '}
                                <strong className="text-rose-700">
                                  {formatBs(movBankCommissionPreview.bs)}
                                </strong>{' '}
                                <span className="text-amber-800/80">
                                  ({formatUSD(movBankCommissionPreview.usd)})
                                </span>
                              </span>
                              <span>
                                Total a debitar:{' '}
                                <strong>{formatBs(movBankCommissionPreview.totalBs)}</strong>
                              </span>
                            </p>
                          ) : (
                            <p className="text-[10px] text-amber-800/90">
                              Ingresa el monto del gasto arriba para calcular la comisión automáticamente.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {movType === 'GASTO' && (() => {
                    const selectedCmt = treasuryCommitments.find(
                      (c) => c.id === movLinkedCommitmentId
                    );
                    const deductionUSD = selectedCmt
                      ? Math.min(selectedCmt.amountUSD, selectedMovementPreviewUSD)
                      : 0;
                    const remainingAfter = selectedCmt
                      ? Math.max(0, Math.round((selectedCmt.amountUSD - deductionUSD) * 100) / 100)
                      : 0;

                    return (
                      <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                        <label className="flex items-start gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={movIsSalaryAdvance}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setMovIsSalaryAdvance(checked);
                              if (movError) setMovError('');
                              if (checked) {
                                if (!movLinkedCommitmentId && pendingWorkerCommitments.length > 0) {
                                  handleSelectMovSalaryCommitment(pendingWorkerCommitments[0].id);
                                }
                              } else {
                                setMovLinkedCommitmentId('');
                                setMovCreditPersonalAccountId('');
                              }
                            }}
                            className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 flex items-center gap-1.5">
                              <UserCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                              <span>Descontar como vale al sueldo de un trabajador</span>
                            </span>
                            <span className="text-[11px] text-slate-600 block">
                              Resta este monto de los gastos fijos / nómina por pagar asignados al trabajador.
                            </span>
                          </div>
                        </label>

                        {movIsSalaryAdvance && (
                          <div className="pl-5 space-y-2">
                            {pendingWorkerCommitments.length === 0 ? (
                              <p className="text-[11px] text-slate-600 bg-white border border-indigo-200 rounded-lg p-2.5">
                                No hay sueldos ni gastos fijos pendientes en Planificación de Pagos. Agrega primero el sueldo del trabajador.
                              </p>
                            ) : (
                              <>
                                <select
                                  value={movLinkedCommitmentId}
                                  onChange={(e) => handleSelectMovSalaryCommitment(e.target.value)}
                                  className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                  <option value="">-- Selecciona el sueldo / trabajador --</option>
                                  {pendingWorkerCommitments.map((cm) => (
                                    <option key={cm.id} value={cm.id}>
                                      [{getCommitmentCategoryMeta(cm.category).shortLabel}]{' '}
                                      {cm.workerName ? `${cm.workerName} · ` : ''}
                                      {cm.title} — Por pagar: {formatUSD(cm.amountUSD)}
                                    </option>
                                  ))}
                                </select>

                                {selectedCmt && (
                                  <div className="bg-white border border-indigo-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <span className="text-slate-600">
                                      Saldo restante del trabajador tras el vale:
                                    </span>
                                    <span
                                      className={`font-mono font-bold tabular-nums ${
                                        remainingAfter <= 0.009
                                          ? 'text-emerald-700'
                                          : 'text-indigo-800'
                                      }`}
                                    >
                                      {formatUSD(remainingAfter)}
                                      {remainingAfter <= 0.009 && selectedMovementPreviewUSD > 0
                                        ? ' (Liquidado)'
                                        : ''}
                                    </span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {personalAccounts.length > 0 &&
                          (movIsSalaryAdvance ||
                            movCategory.toLowerCase().includes('vale') ||
                            movCategory.toLowerCase().includes('adelanto')) && (
                            <div className="pt-2 border-t border-indigo-200/80 space-y-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] font-semibold text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={Boolean(movCreditPersonalAccountId)}
                                  onChange={(e) => {
                                    setMovCreditPersonalAccountId(
                                      e.target.checked ? personalAccounts[0]?.id || '' : ''
                                    );
                                  }}
                                  className="rounded border-indigo-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <span>Acreditar también este vale en mi Cuenta Personal</span>
                              </label>
                              {movCreditPersonalAccountId && (
                                <select
                                  value={movCreditPersonalAccountId}
                                  onChange={(e) => setMovCreditPersonalAccountId(e.target.value)}
                                  className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-medium text-slate-900"
                                >
                                  {personalAccounts.map((pa) => (
                                    <option key={pa.id} value={pa.id}>
                                      Acreditar en: {pa.name} ({pa.currency})
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  })()}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Descripción / Concepto *
                    </label>
                    <input
                      type="text"
                      value={movDescription}
                      onChange={(e) => setMovDescription(e.target.value)}
                      placeholder={
                        movType === 'INGRESO'
                          ? 'Ej: Depósito de ventas en efectivo del día'
                          : 'Ej: Pago servicio eléctrico / Vale de sueldo'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Referencia
                      </label>
                      <input
                        type="text"
                        value={movReference}
                        onChange={(e) => setMovReference(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {movType === 'INGRESO' ? 'Origen / Cliente' : 'Beneficiario'}
                      </label>
                      <input
                        type="text"
                        value={movBeneficiary}
                        onChange={(e) => setMovBeneficiary(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                      />
                    </div>
                  </div>

                  {movType === 'GASTO' && (
                    <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        checked={movSyncExpense}
                        onChange={(e) => setMovSyncExpense(e.target.checked)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                      />
                      <span className="text-slate-700 font-medium">
                        Sincronizar también con la vista Gastos del Negocio
                      </span>
                    </label>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsMovementModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer ${
                        movType === 'INGRESO'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-slate-900 hover:bg-slate-800'
                      }`}
                    >
                      {movType === 'INGRESO' ? 'Guardar Ingreso' : 'Guardar Gasto'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Unified Modal: Gestor de Categorías de Registros y Gastos */}
      {isCategoriesModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Categorías de Registros y Gastos
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Crea y administra categorías para gastos, ingresos y pagos planificados
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCategoriesModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto text-xs">
              {/* Tabs: Gastos | Ingresos / Registros | Pagos Planificados */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setCatManagerTab('GASTO');
                    setCatManagerFeedback(null);
                  }}
                  className={`py-2 px-2 rounded-lg font-bold transition-colors cursor-pointer ${
                    catManagerTab === 'GASTO'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gastos ({expenseCategories.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCatManagerTab('INGRESO');
                    setCatManagerFeedback(null);
                  }}
                  className={`py-2 px-2 rounded-lg font-bold transition-colors cursor-pointer ${
                    catManagerTab === 'INGRESO'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ingresos ({incomeCategories.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCatManagerTab('COMPROMISO');
                    setCatManagerFeedback(null);
                  }}
                  className={`py-2 px-2 rounded-lg font-bold transition-colors cursor-pointer ${
                    catManagerTab === 'COMPROMISO'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Planificados ({commitmentCategories.length})
                </button>
              </div>

              {/* Add new category form */}
              <form onSubmit={handleAddCategoryFromManager} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCatManagerInput}
                  onChange={(e) => setNewCatManagerInput(e.target.value)}
                  placeholder={
                    catManagerTab === 'GASTO'
                      ? 'Nueva categoría de gasto (ej: Combustible, Fletes, Comida...)'
                      : catManagerTab === 'INGRESO'
                        ? 'Nueva categoría de ingreso/registro (ej: Comisiones, Alquiler...)'
                        : 'Nueva categoría de pago planificado (ej: Impuestos, Seguro...)'
                  }
                  className="flex-1 px-3 py-2.5 border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </form>

              {catManagerFeedback && (
                <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  {catManagerFeedback}
                </p>
              )}

              {/* Active tab category list */}
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {catManagerTab === 'GASTO' &&
                  expenseCategories.map((cat) => {
                    const isCustom = !defaultExpenseCatSet.has(cat.toLowerCase());
                    return (
                      <div
                        key={cat}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 block truncate">
                            {cat}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {isCustom ? 'Categoría personalizada · Disponible en Gastos y Tesorería' : 'Predeterminada'}
                          </span>
                        </div>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => deleteExpenseCategory(cat)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Eliminar categoría personalizada"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                {catManagerTab === 'INGRESO' &&
                  incomeCategories.map((cat) => {
                    const isCustom = !defaultIncomeCatSet.has(cat.toLowerCase());
                    return (
                      <div
                        key={cat}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800 block truncate">
                            {cat}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {isCustom ? 'Categoría personalizada de ingresos/registros' : 'Predeterminada'}
                          </span>
                        </div>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => deleteIncomeCategory(cat)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Eliminar categoría personalizada"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                {catManagerTab === 'COMPROMISO' &&
                  commitmentCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 block truncate">
                          {cat.label}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {cat.isCustom ? 'Categoría personalizada de pagos planificados' : 'Predeterminada'}
                        </span>
                      </div>
                      {cat.isCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteCommitmentCategory(cat.id);
                            if (commitmentCategoryFilter === cat.id) {
                              setCommitmentCategoryFilter('ALL');
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Eliminar categoría personalizada"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setIsCategoriesModalOpen(false)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Comprar Dólares en Efectivo ($) descontando de cuenta de tesorería */}
      {isCashUsdModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsCashUsdModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Banknote className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Comprar Dólares en Efectivo ($)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Suma dólares físicos a tu caja y descuenta automáticamente el monto de la cuenta con la que pagaste
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCashUsdModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCashUsdPurchase}
              className="p-5 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto"
            >
              {cashUsdError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {cashUsdError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 leading-relaxed">
                Selecciona <strong>de qué cuenta de tesorería</strong> salió el dinero, cuánto pagaste y cuántos <strong>dólares en efectivo ($)</strong> compraste. El monto se descontará automáticamente de esa cuenta y los dólares ingresarán en tu caja de efectivo.
              </div>

              {/* Destination Cash USD Account + Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Caja Efectivo USD destino *
                  </label>
                  {cashUsdTargetAccounts.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleQuickCreateCashUsdAccount}
                      className="w-full px-3 py-2 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Crear Caja Efectivo USD</span>
                    </button>
                  ) : (
                    <select
                      value={cashUsdTargetAccountId}
                      onChange={(e) => {
                        const nextTargetId = e.target.value;
                        setCashUsdTargetAccountId(nextTargetId);
                        if (cashUsdSourceAccountId === nextTargetId) {
                          const alt = treasuryAccounts.find((a) => a.id !== nextTargetId);
                          setCashUsdSourceAccountId(alt?.id || '');
                        }
                        if (cashUsdError) setCashUsdError('');
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    >
                      {cashUsdTargetAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({formatNativeBalance(acc.currency, acc.nativeBalance)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fecha de la compra *
                  </label>
                  <input
                    type="date"
                    value={cashUsdDate}
                    onChange={(e) => setCashUsdDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              </div>

              {/* Source Account to Deduct From */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ¿De qué cuenta se hizo la compra? (Se descuenta de Tesorería) *
                </label>
                <select
                  value={cashUsdSourceAccountId}
                  onChange={(e) => {
                    setCashUsdSourceAccountId(e.target.value);
                    if (cashUsdError) setCashUsdError('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <option value="">-- Selecciona la cuenta desde donde pagaste --</option>
                  {cashUsdSourceCandidates.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      [{ACCOUNT_GROUP_META[acc.group].shortLabel}] {acc.name} — Saldo:{' '}
                      {formatNativeBalance(acc.currency, acc.nativeBalance)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Purchased Cash USD & Spent Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ¿Cuántos dólares en efectivo compraste? ($) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-emerald-700">
                      $
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={cashUsdPurchasedInput}
                      onChange={(e) => {
                        setCashUsdPurchasedInput(e.target.value);
                        if (cashUsdError) setCashUsdError('');
                      }}
                      placeholder="Ej: 100.00"
                      className="w-full pl-8 pr-12 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-emerald-700">
                      USD
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block font-semibold text-slate-700">
                      {cashUsdPurchasePreview.spentCurrency === 'BS'
                        ? '¿Cuántos Bolívares pagaste? (Bs.) *'
                        : cashUsdPurchasePreview.spentCurrency === 'USDT'
                          ? '¿Cuántos USDT gastaste? *'
                          : '¿Cuánto pagaste de la cuenta? ($) *'}
                    </label>
                    {cashUsdPurchasePreview.spentCurrency === 'BS' &&
                      cashUsdPurchasePreview.validUsd > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const suggestedBs =
                              Math.round(cashUsdPurchasePreview.validUsd * bcvRate * 100) / 100;
                            setCashUsdSpentInput(suggestedBs.toFixed(2));
                          }}
                          className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer shrink-0"
                          title={`Calcular con tasa BCV actual (Bs. ${bcvRate.toFixed(2)})`}
                        >
                          Usar BCV
                        </button>
                      )}
                  </div>
                  <div className="relative">
                    {cashUsdPurchasePreview.spentCurrency === 'BS' && (
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-rose-600">
                        Bs.
                      </span>
                    )}
                    {cashUsdPurchasePreview.spentCurrency === 'USD' && (
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-rose-600">
                        $
                      </span>
                    )}
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={cashUsdSpentInput}
                      onChange={(e) => {
                        setCashUsdSpentInput(e.target.value);
                        if (cashUsdError) setCashUsdError('');
                      }}
                      placeholder={
                        cashUsdPurchasePreview.spentCurrency === 'BS'
                          ? 'Ej: 95000.00'
                          : cashUsdPurchasePreview.spentCurrency === 'USDT'
                            ? 'Ej: 102.00'
                            : 'Ej: 100.00'
                      }
                      className={`w-full py-2.5 rounded-xl border border-rose-200 bg-rose-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25 ${
                        cashUsdPurchasePreview.spentCurrency === 'BS'
                          ? 'pl-10 pr-3'
                          : cashUsdPurchasePreview.spentCurrency === 'USD'
                            ? 'pl-8 pr-3'
                            : 'pl-3 pr-14'
                      }`}
                    />
                    {cashUsdPurchasePreview.spentCurrency === 'USDT' && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-rose-600">
                        USDT
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Payment Channel (Same-Bank Transfer vs Pago Móvil + Optional Bank Commission) */}
              {cashUsdPurchasePreview.spentCurrency === 'BS' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      ¿Cómo se realizó el pago en Bolívares? *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCashUsdPaymentChannel('TRANSFERENCIA_MISMO_BANCO');
                          setCashUsdIncludeCommission(false);
                        }}
                        className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          cashUsdPaymentChannel === 'TRANSFERENCIA_MISMO_BANCO'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block font-bold text-xs">Transferencia mismo banco</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          Sin comisión bancaria adicional
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCashUsdPaymentChannel('PAGO_MOVIL');
                        }}
                        className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          cashUsdPaymentChannel === 'PAGO_MOVIL'
                            ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block font-bold text-xs">Pago Móvil</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          Permite descontar comisión del banco
                        </span>
                      </button>
                    </div>
                  </div>

                  {cashUsdPaymentChannel === 'PAGO_MOVIL' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2.5">
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={cashUsdIncludeCommission}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setCashUsdIncludeCommission(checked);
                            if (checked && !cashUsdCommissionInput) {
                              setCashUsdCommissionMode('PERCENT');
                              setCashUsdCommissionInput('0.3');
                            }
                          }}
                          className="mt-0.5 w-4 h-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="block font-bold text-amber-950 text-xs">
                            Descontar también la comisión del banco (Pago Móvil)
                          </span>
                          <span className="block text-[10px] text-amber-800/90 mt-0.5">
                            Se debitará de la misma cuenta bancaria como un movimiento vinculado de Comisión Bancaria.
                          </span>
                        </div>
                      </label>

                      {cashUsdIncludeCommission && (
                        <div className="space-y-2 pt-1 border-t border-amber-200/80">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {['0.3', '0.5', '1', '1.5'].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => {
                                    setCashUsdCommissionMode('PERCENT');
                                    setCashUsdCommissionInput(pct);
                                  }}
                                  className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer font-mono ${
                                    cashUsdCommissionMode === 'PERCENT' &&
                                    cashUsdCommissionInput === pct
                                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                                      : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100/70'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white border border-amber-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setCashUsdCommissionMode('PERCENT');
                                  setCashUsdCommissionInput('0.3');
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                                  cashUsdCommissionMode === 'PERCENT'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Porcentaje (%)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCashUsdCommissionMode('AMOUNT');
                                  setCashUsdCommissionInput('');
                                }}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                                  cashUsdCommissionMode === 'AMOUNT'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Monto (Bs.)
                              </button>
                            </div>
                          </div>

                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={cashUsdCommissionInput}
                              onChange={(e) => setCashUsdCommissionInput(e.target.value)}
                              placeholder={
                                cashUsdCommissionMode === 'PERCENT'
                                  ? 'Ej: 0.3 (0.3% interbancario)'
                                  : 'Ej: 285.00 Bs.'
                              }
                              className="w-full pl-3 pr-12 py-2 rounded-xl border border-amber-300 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-amber-700">
                              {cashUsdCommissionMode === 'PERCENT' ? '%' : 'Bs.'}
                            </span>
                          </div>

                          {cashUsdPurchasePreview.commissionAmount > 0 && (
                            <p className="text-[10px] font-mono font-semibold text-amber-950 flex flex-wrap items-center justify-between gap-1">
                              <span>
                                Comisión a descontar:{' '}
                                <strong className="text-rose-700">
                                  {formatBs(cashUsdPurchasePreview.commissionAmount)}
                                </strong>
                              </span>
                              <span>
                                Total a debitar:{' '}
                                <strong>{formatBs(cashUsdPurchasePreview.totalSourceDeduct)}</strong>
                              </span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live Treasury Impact Preview */}
              {(cashUsdPurchasePreview.validSpent > 0 || cashUsdPurchasePreview.validUsd > 0) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                      Resumen del Movimiento en Tesorería
                    </span>
                    {cashUsdPurchasePreview.spentCurrency === 'BS' &&
                      cashUsdPurchasePreview.effectiveRate > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-200 text-emerald-950 font-mono font-bold text-[11px] tabular-nums">
                          Tasa real: Bs.{' '}
                          {cashUsdPurchasePreview.effectiveRate.toLocaleString('es-VE', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          / $
                        </span>
                      )}
                    {cashUsdPurchasePreview.spentCurrency !== 'BS' &&
                      Math.abs(cashUsdPurchasePreview.diffAmount) > 0.009 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-200 text-amber-950 font-mono font-bold text-[11px] tabular-nums">
                          Diferencia:{' '}
                          {cashUsdPurchasePreview.diffAmount > 0 ? '+' : ''}
                          {cashUsdPurchasePreview.diffAmount.toFixed(2)}{' '}
                          {cashUsdPurchasePreview.spentCurrency}
                        </span>
                      )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    {/* Deduction Card */}
                    <div className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-1">
                      <p className="text-[10px] font-bold text-rose-700 uppercase">
                        Se descuenta de:
                      </p>
                      <p className="font-bold text-slate-900 truncate">
                        {cashUsdPurchasePreview.sourceAcc?.name || 'Selecciona una cuenta'}
                      </p>
                      {cashUsdPurchasePreview.sourceAcc && cashUsdPurchasePreview.validSpent > 0 && (
                        <>
                          <p className="font-mono font-bold text-rose-600 tabular-nums">
                            -{' '}
                            {formatNativeBalance(
                              cashUsdPurchasePreview.sourceAcc.currency,
                              cashUsdPurchasePreview.validSpent
                            )}
                          </p>
                          {cashUsdPurchasePreview.commissionAmount > 0 && (
                            <>
                              <p className="text-[10px] font-mono text-amber-800 tabular-nums">
                                + Comisión Pago Móvil: -{' '}
                                {formatNativeBalance(
                                  cashUsdPurchasePreview.sourceAcc.currency,
                                  cashUsdPurchasePreview.commissionAmount
                                )}
                              </p>
                              <p className="text-[10px] font-mono font-extrabold text-rose-700 tabular-nums pt-0.5 border-t border-rose-100">
                                Total debitado: -{' '}
                                {formatNativeBalance(
                                  cashUsdPurchasePreview.sourceAcc.currency,
                                  cashUsdPurchasePreview.totalSourceDeduct
                                )}
                              </p>
                            </>
                          )}
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                            Nuevo saldo:{' '}
                            <span
                              className={
                                cashUsdPurchasePreview.sourceNextNative < 0
                                  ? 'font-bold text-rose-600'
                                  : 'font-bold text-slate-800'
                              }
                            >
                              {formatNativeBalance(
                                cashUsdPurchasePreview.sourceAcc.currency,
                                cashUsdPurchasePreview.sourceNextNative
                              )}
                            </span>
                          </p>
                        </>
                      )}
                    </div>

                    {/* Credit Card */}
                    <div className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                      <p className="text-[10px] font-bold text-emerald-700 uppercase">
                        Ingresa en Efectivo:
                      </p>
                      <p className="font-bold text-slate-900 truncate">
                        {cashUsdPurchasePreview.targetAcc?.name || 'Selecciona caja USD'}
                      </p>
                      {cashUsdPurchasePreview.targetAcc && cashUsdPurchasePreview.validUsd > 0 && (
                        <>
                          <p className="font-mono font-bold text-emerald-600 tabular-nums">
                            + {formatUSD(cashUsdPurchasePreview.validUsd)}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                            Nuevo saldo:{' '}
                            <span className="font-bold text-emerald-700">
                              {formatNativeBalance(
                                cashUsdPurchasePreview.targetAcc.currency,
                                cashUsdPurchasePreview.targetNextNative
                              )}
                            </span>
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {cashUsdPurchasePreview.exceedsSourceBalance &&
                    cashUsdPurchasePreview.sourceAcc && (
                      <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          El total a debitar supera el saldo actual de{' '}
                          <strong>{cashUsdPurchasePreview.sourceAcc.name}</strong>. Puedes
                          continuar y la cuenta quedará en saldo negativo hasta que registres
                          ingresos o ajustes su saldo.
                        </span>
                      </div>
                    )}
                </div>
              )}

              {/* Reference & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Referencia / Comprobante
                  </label>
                  <input
                    type="text"
                    value={cashUsdReference}
                    onChange={(e) => setCashUsdReference(e.target.value)}
                    placeholder="Ej: Pago Móvil #4829"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Notas (opcional)
                  </label>
                  <input
                    type="text"
                    value={cashUsdNotes}
                    onChange={(e) => setCashUsdNotes(e.target.value)}
                    placeholder="Ej: Cambio de efectivo para caja"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCashUsdModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Confirmar Compra de Dólares</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Transferencia entre Bancos Nacionales (con comisión opcional descontada en origen) */}
      {isBankTransferModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsBankTransferModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Transferencia entre Bancos Nacionales
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Mueve saldo entre tus cuentas bancarias y descuenta la comisión en la cuenta de origen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBankTransferModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveBankTransfer}
              className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto"
            >
              {transferError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {transferError}
                </div>
              )}

              {/* Source & Target National Bank Accounts (Business + Personal Bancamiga) */}
              <div className="space-y-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cuenta de Origen (de donde sale el dinero) *
                  </label>
                  <select
                    value={transferSourceAccountId}
                    onChange={(e) => {
                      const nextSourceId = e.target.value;
                      setTransferSourceAccountId(nextSourceId);
                      const nextSourceAcc = transferableBankAccounts.find(
                        (a) => a.id === nextSourceId
                      );
                      if (nextSourceAcc) {
                        setTransferInputCurrency(nextSourceAcc.currency === 'USD' ? 'USD' : 'BS');
                      }
                      if (nextSourceId === transferTargetAccountId) {
                        const alt = transferableBankAccounts.find((b) => b.id !== nextSourceId);
                        if (alt) setTransferTargetAccountId(alt.id);
                      }
                      if (transferError) setTransferError('');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    {nationalBankAccounts.length > 0 && (
                      <optgroup label="Bancos del Negocio (Tesorería)">
                        {nationalBankAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} — Saldo: {formatNativeBalance(acc.currency, acc.nativeBalance)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {personalBankAccounts.length > 0 && (
                      <optgroup label="Cuentas Personales (Fuera de Tesorería · Deuda hacia ti)">
                        {personalBankAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            [Personal] {acc.name} — Saldo:{' '}
                            {formatNativeBalance(acc.currency, acc.nativeBalance)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div className="flex justify-center -my-1">
                  <button
                    type="button"
                    onClick={handleSwapBankTransferAccounts}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[11px] font-bold text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
                    title="Invertir cuenta de origen y cuenta de destino"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Invertir cuentas</span>
                  </button>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cuenta de Destino (a donde llega el dinero) *
                  </label>
                  <select
                    value={transferTargetAccountId}
                    onChange={(e) => {
                      setTransferTargetAccountId(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    <option value="">Selecciona cuenta de destino...</option>
                    {nationalBankAccounts.some((acc) => acc.id !== transferSourceAccountId) && (
                      <optgroup label="Bancos del Negocio (Tesorería)">
                        {nationalBankAccounts
                          .filter((acc) => acc.id !== transferSourceAccountId)
                          .map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} — Saldo: {formatNativeBalance(acc.currency, acc.nativeBalance)}
                            </option>
                          ))}
                      </optgroup>
                    )}
                    {personalBankAccounts.some((acc) => acc.id !== transferSourceAccountId) && (
                      <optgroup label="Cuentas Personales (Fuera de Tesorería · Deuda hacia ti)">
                        {personalBankAccounts
                          .filter((acc) => acc.id !== transferSourceAccountId)
                          .map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              [Personal] {acc.name} — Saldo:{' '}
                              {formatNativeBalance(acc.currency, acc.nativeBalance)}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Quick 1-click creation of Personal Bancamiga if not yet present */}
              {!hasPersonalBancamigaAccount && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/75 p-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-indigo-950">
                      ¿Usas tu cuenta personal de Bancamiga?
                    </p>
                    <p className="text-[10px] text-indigo-800/85 leading-snug">
                      Agrégala aquí en 1 clic. No suma en la liquidez del negocio y registra el dinero enviado como deuda hacia ti.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickCreateAndSelectPersonalBancamiga}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Agregar Bancamiga Personal</span>
                  </button>
                </div>
              )}

              {/* Owner Debt Registration Panel (Personal -> Business Bank) */}
              {bankTransferPreview.isPersonalToBusiness && bankTransferPreview.sourceAcc && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={transferRegisterAsOwnerDebt}
                      onChange={(e) => setTransferRegisterAsOwnerDebt(e.target.checked)}
                      className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="leading-snug">
                      <span className="block font-bold text-indigo-950">
                        Registrar como deuda del negocio hacia {bankTransferPreview.sourceAcc.name}
                      </span>
                      <span className="block text-[10px] text-indigo-800/85">
                        El saldo se descuenta de tu cuenta personal, entra al banco del negocio y queda registrado como deuda a tu favor para saldarla luego.
                      </span>
                    </span>
                  </label>

                  {transferRegisterAsOwnerDebt && (
                    <div className="space-y-2.5 pt-2 border-t border-indigo-200/80">
                      {activeOwnerDebts.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white border border-indigo-200">
                          <button
                            type="button"
                            onClick={() => setTransferOwnerDebtMode('NEW')}
                            className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                              transferOwnerDebtMode === 'NEW'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Crear nueva deuda
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferOwnerDebtMode('EXISTING');
                              if (!transferTargetDebtId && activeOwnerDebts[0]) {
                                setTransferTargetDebtId(activeOwnerDebts[0].id);
                              }
                            }}
                            className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                              transferOwnerDebtMode === 'EXISTING'
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Sumar a deuda activa ({activeOwnerDebts.length})
                          </button>
                        </div>
                      )}

                      {transferOwnerDebtMode === 'NEW' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                              Concepto de la deuda (Opcional)
                            </label>
                            <input
                              type="text"
                              value={transferDebtTitle}
                              onChange={(e) => setTransferDebtTitle(e.target.value)}
                              placeholder={`Transferencia ${bankTransferPreview.sourceAcc.name} → ${bankTransferPreview.targetAcc?.name || 'Negocio'}`}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                              Prioridad
                            </label>
                            <select
                              value={transferDebtPriority}
                              onChange={(e) =>
                                setTransferDebtPriority(e.target.value as DebtPriority)
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                            >
                              <option value="ALTA">Alta</option>
                              <option value="URGENTE">Urgente</option>
                              <option value="MEDIA">Media</option>
                              <option value="BAJA">Baja</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-900 mb-1">
                            Deuda activa hacia tu cuenta personal *
                          </label>
                          <select
                            value={transferTargetDebtId}
                            onChange={(e) => setTransferTargetDebtId(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                          >
                            {activeOwnerDebts.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.debtNumber} · {d.title} (Saldo: {formatUSD(d.remainingAmountUSD)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Business -> Personal Bank destination mode */}
              {bankTransferPreview.isBusinessToPersonal && bankTransferPreview.targetAcc && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
                  <p className="font-bold text-amber-950 text-[11px]">
                    Destino es tu Cuenta Personal ({bankTransferPreview.targetAcc.name})
                  </p>
                  {activeOwnerDebts.length > 0 ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white border border-amber-200">
                        <button
                          type="button"
                          onClick={() => setTransferBusinessToPersonalMode('DEBT_PAYMENT')}
                          className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                            transferBusinessToPersonalMode === 'DEBT_PAYMENT'
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Abonar deuda pendiente
                        </button>
                        <button
                          type="button"
                          onClick={() => setTransferBusinessToPersonalMode('TRANSFER')}
                          className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                            transferBusinessToPersonalMode === 'TRANSFER'
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Transferencia directa
                        </button>
                      </div>
                      {transferBusinessToPersonalMode === 'DEBT_PAYMENT' && (
                        <select
                          value={transferTargetDebtId}
                          onChange={(e) => setTransferTargetDebtId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                        >
                          {activeOwnerDebts.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.debtNumber} · {d.title} (Pendiente: {formatUSD(d.remainingAmountUSD)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <p className="text-[10px] text-amber-900/85">
                      Se descontará del banco del negocio y se acreditará como ingreso en tu cuenta personal (fuera de tesorería).
                    </p>
                  )}
                </div>
              )}

              {/* Date & Input Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fecha de transferencia *
                  </label>
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Moneda del monto
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                    <button
                      type="button"
                      onClick={() => setTransferInputCurrency('BS')}
                      className={`py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                        transferInputCurrency === 'BS'
                          ? 'bg-white text-blue-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Bolívares (Bs.)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferInputCurrency('USD')}
                      className={`py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                        transferInputCurrency === 'USD'
                          ? 'bg-white text-blue-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Dólares ($ BCV)
                    </button>
                  </div>
                </div>
              </div>

              {/* Transfer Amount */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Monto a transferir ({transferInputCurrency === 'BS' ? 'Bs.' : 'USD'}) *
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={transferAmountInput}
                    onChange={(e) => {
                      setTransferAmountInput(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    placeholder={transferInputCurrency === 'BS' ? 'Ej: 15000.00' : 'Ej: 100.00'}
                    className="w-full pl-3 pr-14 py-2.5 rounded-xl border border-blue-200 bg-blue-50/30 font-mono text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-blue-700">
                    {transferInputCurrency === 'BS' ? 'Bs.' : 'USD'}
                  </span>
                </div>
                {bankTransferPreview.validAmount > 0 && (
                  <p className="text-[10px] text-slate-500 font-mono mt-1 tabular-nums">
                    Equivalente BCV:{' '}
                    {transferInputCurrency === 'BS'
                      ? formatUSD(bankTransferPreview.amountUSD)
                      : formatBs(bankTransferPreview.amountBs)}
                  </p>
                )}
              </div>

              {/* Optional Transaction Commission (Deducted from Source Account) */}
              <div className="rounded-xl border border-amber-200/90 bg-amber-50/50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-slate-800">
                      Comisión de transacción (Opcional)
                    </label>
                    <p className="text-[10px] text-slate-600">
                      Si el banco cobra comisión, se descuenta únicamente de la cuenta de origen.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white border border-amber-200">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferCommissionMode('AMOUNT');
                        setTransferCommissionInput('');
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                        transferCommissionMode === 'AMOUNT'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Monto ({transferInputCurrency === 'BS' ? 'Bs.' : '$'})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferCommissionMode('PERCENT');
                        setTransferCommissionInput('');
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                        transferCommissionMode === 'PERCENT'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Porcentaje (%)
                    </button>
                  </div>
                </div>

                {/* Quick Commission Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTransferCommissionInput('');
                    }}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                      !transferCommissionInput || parseFloat(transferCommissionInput) <= 0
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    Sin comisión
                  </button>
                  {['0.3', '0.5', '1', '1.5'].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setTransferCommissionMode('PERCENT');
                        setTransferCommissionInput(pct);
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer font-mono ${
                        transferCommissionMode === 'PERCENT' && transferCommissionInput === pct
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100/70'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={transferCommissionInput}
                    onChange={(e) => setTransferCommissionInput(e.target.value)}
                    placeholder={
                      transferCommissionMode === 'PERCENT'
                        ? 'Ej: 0.3 (0.3% interbancaria)'
                        : transferInputCurrency === 'BS'
                          ? 'Ej: 45.00 Bs (dejar vacío si es 0)'
                          : 'Ej: 0.50 USD (dejar vacío si es 0)'
                    }
                    className="w-full pl-3 pr-14 py-2 rounded-xl border border-amber-300 bg-white font-mono text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-amber-700">
                    {transferCommissionMode === 'PERCENT'
                      ? '%'
                      : transferInputCurrency === 'BS'
                        ? 'Bs.'
                        : 'USD'}
                  </span>
                </div>

                {bankTransferPreview.commissionBs > 0 && (
                  <p className="text-[11px] font-semibold text-amber-900 font-mono tabular-nums">
                    Comisión a descontar en origen: {formatBs(bankTransferPreview.commissionBs)} (≈{' '}
                    {formatUSD(bankTransferPreview.commissionUSD)})
                  </p>
                )}
              </div>

              {/* Live Treasury Impact Preview */}
              {bankTransferPreview.validAmount > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                      Resumen del Movimiento en Bancos
                    </span>
                    <span className="text-[10px] font-mono font-semibold text-slate-500 tabular-nums">
                      BCV: Bs. {bcvRate.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    {/* Source Account Deduction */}
                    <div className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[10px] font-bold text-rose-700 uppercase">
                          Sale de origen:
                        </p>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            bankTransferPreview.sourceIsPersonal
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {bankTransferPreview.sourceIsPersonal ? 'Cuenta Personal' : 'Tesorería'}
                        </span>
                      </div>
                      <p className="font-bold text-slate-900 truncate">
                        {bankTransferPreview.sourceAcc?.name || 'Cuenta origen'}
                      </p>
                      {bankTransferPreview.sourceAcc && (
                        <>
                          <div className="text-[10px] text-slate-600 font-mono tabular-nums space-y-0.5">
                            <p>
                              Transferencia: -{' '}
                              {formatNativeBalance(
                                bankTransferPreview.sourceAcc.currency,
                                bankTransferPreview.sourceTransferNative
                              )}
                            </p>
                            {bankTransferPreview.sourceCommissionNative > 0 && (
                              <p className="text-amber-800 font-semibold">
                                Comisión: -{' '}
                                {formatNativeBalance(
                                  bankTransferPreview.sourceAcc.currency,
                                  bankTransferPreview.sourceCommissionNative
                                )}
                              </p>
                            )}
                          </div>
                          <p className="font-mono font-bold text-rose-600 tabular-nums pt-0.5 border-t border-slate-100">
                            Total: -{' '}
                            {formatNativeBalance(
                              bankTransferPreview.sourceAcc.currency,
                              bankTransferPreview.sourceDeductNative
                            )}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                            Nuevo saldo:{' '}
                            <span
                              className={
                                bankTransferPreview.sourceNextNative < 0
                                  ? 'font-bold text-rose-600'
                                  : 'font-bold text-slate-800'
                              }
                            >
                              {formatNativeBalance(
                                bankTransferPreview.sourceAcc.currency,
                                bankTransferPreview.sourceNextNative
                              )}
                            </span>
                          </p>
                        </>
                      )}
                    </div>

                    {/* Destination Account Credit */}
                    <div className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[10px] font-bold text-emerald-700 uppercase">
                          Ingresa a destino:
                        </p>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            bankTransferPreview.targetIsPersonal
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {bankTransferPreview.targetIsPersonal ? 'Cuenta Personal' : 'Tesorería'}
                        </span>
                      </div>
                      <p className="font-bold text-slate-900 truncate">
                        {bankTransferPreview.targetAcc?.name || 'Cuenta destino'}
                      </p>
                      {bankTransferPreview.targetAcc && (
                        <>
                          <p className="font-mono font-bold text-emerald-600 tabular-nums">
                            +{' '}
                            {formatNativeBalance(
                              bankTransferPreview.targetAcc.currency,
                              bankTransferPreview.targetCreditNative
                            )}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Monto neto acreditado (sin comisión)
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums pt-0.5 border-t border-slate-100">
                            Nuevo saldo:{' '}
                            <span className="font-bold text-emerald-700">
                              {formatNativeBalance(
                                bankTransferPreview.targetAcc.currency,
                                bankTransferPreview.targetNextNative
                              )}
                            </span>
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  {bankTransferPreview.isPersonalToBusiness &&
                    transferRegisterAsOwnerDebt &&
                    bankTransferPreview.sourceAcc && (
                      <div className="flex items-start gap-2 text-[11px] text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                        <UserCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          Se registrará automáticamente una deuda de{' '}
                          <strong className="font-mono tabular-nums">
                            {formatUSD(bankTransferPreview.amountUSD)}
                          </strong>{' '}
                          ({formatBs(bankTransferPreview.amountBs)}) a favor de{' '}
                          <strong>{bankTransferPreview.sourceAcc.name}</strong> en Deudas del Negocio
                          y en tu Cuenta Personal.
                        </span>
                      </div>
                    )}

                  {bankTransferPreview.exceedsSourceBalance && bankTransferPreview.sourceAcc && (
                    <div className="flex items-start gap-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        El total a descontar supera el saldo actual de{' '}
                        <strong>{bankTransferPreview.sourceAcc.name}</strong>. Puedes continuar y
                        la cuenta quedará en saldo negativo hasta que ajustes o registres ingresos.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Reference & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    N° de Referencia (Opcional)
                  </label>
                  <input
                    type="text"
                    value={transferReference}
                    onChange={(e) => setTransferReference(e.target.value)}
                    placeholder="Ej: 00482910"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nota / Motivo (Opcional)
                  </label>
                  <input
                    type="text"
                    value={transferNotes}
                    onChange={(e) => setTransferNotes(e.target.value)}
                    placeholder="Ej: Pago móvil interbancario, fondeo"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsBankTransferModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Confirmar Transferencia</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Edit Existing Treasury Movement */}
      {editingMovement && (() => {
        const selectedEditAcc = treasuryAccounts.find((a) => a.id === editMovAccountId);
        const origAcc = treasuryAccounts.find((a) => a.id === editingMovement.accountId);
        const rateNum = parseFloat(editMovBcvRate) || bcvRate;
        const amtNum = parseFloat(editMovAmountInput) || 0;
        const previewUSD =
          amtNum > 0
            ? editMovInputCurrency === 'BS'
              ? Math.round((amtNum / rateNum) * 100) / 100
              : Math.round(amtNum * 100) / 100
            : 0;
        const previewBs =
          amtNum > 0
            ? editMovInputCurrency === 'BS'
              ? Math.round(amtNum * 100) / 100
              : Math.round(previewUSD * rateNum * 100) / 100
            : 0;
        const isSwitchingAccount = Boolean(
          selectedEditAcc && editingMovement.accountId !== selectedEditAcc.id
        );
        const categorySuggestions = Array.from(
          new Set([
            ...(editMovType === 'INGRESO' ? incomeCategories : expenseCategories),
            editingMovement.category,
          ].filter(Boolean))
        );

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">
                      Editar Movimiento {editingMovement.movementNumber}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Cambia el banco/cuenta, monto, tipo, fecha o concepto; los saldos se recalculan solos.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMovement(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEditMovement} className="p-5 overflow-y-auto space-y-4 text-xs">
                {editMovError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{editMovError}</span>
                  </div>
                )}

                {(editingMovement.expenseId ||
                  editingMovement.purchaseOrderId ||
                  editingMovement.commitmentId ||
                  editingMovement.linkedMovementId) && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>
                      Este movimiento está vinculado a{' '}
                      <strong>
                        {editingMovement.purchaseOrderId
                          ? 'un abono de Orden de Compra'
                          : editingMovement.linkedMovementId
                            ? 'tu Cuenta Personal y Gastos / Nómina'
                            : editingMovement.expenseId
                              ? 'un Gasto Operativo'
                              : 'un Pago Planificado'}
                      </strong>
                      . Al guardar los cambios, también se actualizarán los saldos, el banco y el monto en ese registro.
                    </span>
                  </div>
                )}

                {/* Movement Type */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Tipo de Movimiento
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'GASTO', label: 'Gasto / Salida' },
                        { id: 'INGRESO', label: 'Ingreso / Entrada' },
                        { id: 'PAGO_PLANIFICADO', label: 'Pago Planificado' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setEditMovType(opt.id)}
                        className={`py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                          editMovType === opt.id
                            ? opt.id === 'INGRESO'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : opt.id === 'PAGO_PLANIFICADO'
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Account / Bank Selector */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Banco / Cuenta de Tesorería *
                  </label>
                  <select
                    value={editMovAccountId}
                    onChange={(e) => handleEditMovementAccountChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    required
                  >
                    <option value="">Selecciona una cuenta...</option>
                    {treasuryAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency}) — Saldo actual:{' '}
                        {acc.currency === 'BS'
                          ? formatBs(acc.nativeBalance)
                          : acc.currency === 'USDT'
                            ? `${(acc.nativeBalance || 0).toFixed(2)} USDT`
                            : formatUSD(acc.nativeBalance)}
                      </option>
                    ))}
                  </select>
                  {isSwitchingAccount && selectedEditAcc && (
                    <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                      Cambio de cuenta: se revertirá el saldo en{' '}
                      <strong>{origAcc?.name || editingMovement.accountName}</strong> y se aplicará en{' '}
                      <strong>{selectedEditAcc.name}</strong>.
                    </p>
                  )}
                </div>

                {/* Amount, Currency & Rate */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Moneda</label>
                    <select
                      value={editMovInputCurrency}
                      onChange={(e) =>
                        setEditMovInputCurrency(e.target.value as 'USD' | 'BS' | 'USDT')
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800"
                    >
                      <option value="USD">Dólares ($)</option>
                      <option value="BS">Bolívares (Bs)</option>
                      <option value="USDT">USDT</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Monto ({editMovInputCurrency}) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={editMovAmountInput}
                      onChange={(e) => setEditMovAmountInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tasa BCV</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={editMovBcvRate}
                      onChange={(e) => setEditMovBcvRate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                    />
                  </div>
                </div>

                {amtNum > 0 && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">Equivalente recalculado:</span>
                    <div className="font-mono font-bold text-slate-900">
                      <span>{formatUSD(previewUSD)}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-blue-700">{formatBs(previewBs)}</span>
                    </div>
                  </div>
                )}

                {/* Date & Category */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Fecha *</label>
                    <input
                      type="date"
                      required
                      value={editMovDate}
                      onChange={(e) => setEditMovDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Categoría</label>
                    <input
                      type="text"
                      list="edit-movement-categories-list"
                      value={editMovCategory}
                      onChange={(e) => setEditMovCategory(e.target.value)}
                      placeholder="Ej: Pago a Proveedores, Servicios..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800"
                    />
                    <datalist id="edit-movement-categories-list">
                      {categorySuggestions.map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Concept / Description */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Concepto / Descripción *
                  </label>
                  <input
                    type="text"
                    required
                    value={editMovDescription}
                    onChange={(e) => setEditMovDescription(e.target.value)}
                    placeholder="Descripción del movimiento..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900 font-medium"
                  />
                </div>

                {/* Reference & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Referencia (Opcional)
                    </label>
                    <input
                      type="text"
                      value={editMovReference}
                      onChange={(e) => setEditMovReference(e.target.value)}
                      placeholder="Ej: 00482910"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Notas (Opcional)
                    </label>
                    <input
                      type="text"
                      value={editMovNotes}
                      onChange={(e) => setEditMovNotes(e.target.value)}
                      placeholder="Observaciones adicionales..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditingMovement(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-amber-400" />
                    <span>Guardar Cambios</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
      {/* Modal: Ajustar Bs. / Conciliar Auto-POS */}
      {(reconcilingMovement || reconcilingCommitment) && (() => {
        const isMov = Boolean(reconcilingMovement);
        const targetAcc = treasuryAccounts.find((a) => a.id === recAccountId);
        const currentBs = reconcilingMovement
          ? Number(reconcilingMovement.amountBs) || 0
          : reconcilingCommitment?.isFixedBsAmount && Number(reconcilingCommitment.fixedAmountBs) > 0
            ? Number(reconcilingCommitment.fixedAmountBs) || 0
            : (Number(reconcilingCommitment?.amountUSD) || 0) * bcvRate;
        const parsedNewBs = parseFloat(recActualBs.replace(',', '.'));
        const validNewBs = Number.isFinite(parsedNewBs) && parsedNewBs > 0 ? parsedNewBs : 0;
        const diffBs = isMov && validNewBs > 0 ? Math.round((validNewBs - currentBs) * 100) / 100 : 0;
        const rateUsed =
          reconcilingMovement && reconcilingMovement.bcvRate > 0
            ? reconcilingMovement.bcvRate
            : bcvRate || 1;
        const projectedAccountBs =
          targetAcc && targetAcc.currency === 'BS' && validNewBs > 0
            ? isMov
              ? Math.round((targetAcc.nativeBalance - diffBs) * 100) / 100
              : Math.round((targetAcc.nativeBalance - validNewBs) * 100) / 100
            : null;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Ajustar Bs. / Conciliar Auto-POS
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {reconcilingMovement?.description || reconcilingCommitment?.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReconcilingMovement(null);
                    setReconcilingCommitment(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveReconciliation} className="p-5 space-y-3.5 text-xs">
                {recError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                    {recError}
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      {isMov ? 'Descontado actualmente' : 'Estimado (sin descontar)'}
                    </p>
                    <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {formatBs(currentBs)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Tasa ref.</p>
                    <p className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                      Bs. {rateUsed.toFixed(2)} / $
                    </p>
                  </div>
                </div>

                {!isMov && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Cuenta bancaria a descontar *
                    </label>
                    <select
                      value={recAccountId}
                      onChange={(e) => setRecAccountId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium"
                    >
                      <option value="">Selecciona una cuenta...</option>
                      {treasuryAccounts
                        .filter((a) => !a.isPersonalAccount)
                        .map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({acc.currency === 'BS' ? formatBs(acc.nativeBalance) : formatUSD(acc.nativeBalance)})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Monto real banco (Bs.) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      autoFocus
                      value={recActualBs}
                      onChange={(e) => {
                        setRecActualBs(e.target.value);
                        setRecError('');
                      }}
                      placeholder="Ej: 807.56"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Fecha del cargo
                    </label>
                    <input
                      type="date"
                      value={recDate}
                      onChange={(e) => setRecDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                {validNewBs > 0 && (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-1 text-[11px]">
                    <div className="flex justify-between font-mono tabular-nums">
                      <span className="text-slate-600">Equivalente USD (ref.):</span>
                      <span className="font-bold text-slate-900">
                        {formatUSD(validNewBs / rateUsed)}
                      </span>
                    </div>
                    {isMov && (
                      <div className="flex justify-between font-mono tabular-nums">
                        <span className="text-slate-600">Diferencia en cuenta:</span>
                        <span
                          className={`font-bold ${
                            diffBs === 0
                              ? 'text-emerald-700'
                              : diffBs > 0
                                ? 'text-rose-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {diffBs === 0
                            ? 'Bs. 0,00'
                            : diffBs > 0
                              ? `-${formatBs(diffBs)}`
                              : `+${formatBs(Math.abs(diffBs))}`}
                        </span>
                      </div>
                    )}
                    {projectedAccountBs !== null && targetAcc && (
                      <div className="flex justify-between font-mono tabular-nums pt-1 border-t border-emerald-200/80">
                        <span className="text-slate-700 font-semibold">
                          Nuevo saldo {targetAcc.name}:
                        </span>
                        <span className="font-bold text-emerald-900">
                          {formatBs(projectedAccountBs)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Referencia bancaria (opcional)
                    </label>
                    <input
                      type="text"
                      value={recReference}
                      onChange={(e) => setRecReference(e.target.value)}
                      placeholder="Ej: 00048291"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nota de conciliación (opcional)
                    </label>
                    <input
                      type="text"
                      value={recNotes}
                      onChange={(e) => setRecNotes(e.target.value)}
                      placeholder="Ej: Según estado de cuenta Banesco"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setReconcilingMovement(null);
                      setReconcilingCommitment(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-amber-400" />
                    Guardar y Conciliar
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
