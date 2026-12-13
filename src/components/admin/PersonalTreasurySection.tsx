import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DebtPriority,
  TreasuryAccount,
  TreasuryAccountGroup,
  TreasuryDebt,
} from '../../types';
import { formatBs, formatUSD } from '../../utils/whatsapp';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Coins,
  HandCoins,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

interface PersonalTreasurySectionProps {
  showBanner: (type: 'success' | 'error' | 'info', message: string) => void;
}

const getLocalTodayYMD = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const formatNativeBalance = (acc: TreasuryAccount): string => {
  const val = Number(acc.nativeBalance) || 0;
  if (acc.currency === 'BS') return formatBs(val);
  if (acc.currency === 'USDT') {
    return `${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`;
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
  PRESTAMO_A_NEGOCIO: 'Pago al negocio (Deuda)',
  COBRO_DEUDA_NEGOCIO: 'Reembolso de deuda',
  INGRESO_PERSONAL: 'Ingreso personal',
  RETIRO_PERSONAL: 'Retiro / Gasto personal',
};

export const PersonalTreasurySection: React.FC<PersonalTreasurySectionProps> = ({
  showBanner,
}) => {
  const {
    settings,
    treasuryAccounts,
    personalAccounts,
    personalMovements,
    treasuryCommitments,
    treasuryDebts,
    expenseCategories,
    personalAccountsTotalUSD,
    personalAccountsTotalBs,
    addTreasuryAccount,
    updateTreasuryAccount,
    deleteTreasuryAccount,
    deleteTreasuryMovement,
    recordPersonalPayrollPayment,
    recordBusinessPaymentFromPersonalAccount,
    recordPersonalDirectMovement,
    recordDebtPayment,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const todayStr = getLocalTodayYMD();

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

  const allPendingCommitments = useMemo(
    () => treasuryCommitments.filter((c) => !c.isPaid),
    [treasuryCommitments]
  );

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

  // --- Modal 2: Receive Owner Payroll into Personal Account ---
  const [isPayrollModalOpen, setIsPayrollModalOpen] = useState(false);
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

  // --- Modal 5: Direct Personal Movement (unrelated to business) ---
  const [isDirectModalOpen, setIsDirectModalOpen] = useState(false);
  const [directType, setDirectType] = useState<'INGRESO' | 'GASTO'>('GASTO');
  const [directAccId, setDirectAccId] = useState('');
  const [directCurrency, setDirectCurrency] = useState<'USD' | 'BS' | 'USDT'>('USD');
  const [directAmount, setDirectAmount] = useState('');
  const [directRate, setDirectRate] = useState(String(bcvRate));
  const [directDate, setDirectDate] = useState(todayStr);
  const [directCategory, setDirectCategory] = useState('Gasto Personal');
  const [directDescription, setDirectDescription] = useState('');
  const [directReference, setDirectReference] = useState('');
  const [directNotes, setDirectNotes] = useState('');
  const [directError, setDirectError] = useState('');

  // --- Open Modal Helpers ---
  const openNewPersonalAccountModal = () => {
    setEditingAccount(null);
    setAccName('');
    setAccOwnerName('Dueño');
    setAccGroup('EFECTIVO');
    setAccCurrency('USD');
    setAccNativeBalance('0');
    setAccInstitution('');
    setAccNumber('');
    setAccNotes('');
    setAccError('');
    setIsAccountModalOpen(true);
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

  const openPayrollModal = (presetPersonalAccId?: string) => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal para recibir tu sueldo o nómina.');
      openNewPersonalAccountModal();
      return;
    }
    if (treasuryAccounts.length === 0) {
      showBanner('error', 'No hay cuentas en Tesorería del negocio para descontar el pago.');
      return;
    }
    const defaultSource = treasuryAccounts[0];
    const defaultTarget =
      personalAccounts.find((a) => a.id === presetPersonalAccId) || personalAccounts[0];
    setPayrollSourceId(defaultSource.id);
    setPayrollTargetId(defaultTarget.id);
    setPayrollCommitmentId('');
    setPayrollCurrency(defaultSource.currency);
    setPayrollAmount('');
    setPayrollRate(String(bcvRate));
    setPayrollDate(todayStr);
    setPayrollDescription('Pago de Nómina / Sueldo Dueño');
    setPayrollReference('');
    setPayrollNotes('');
    setPayrollSyncExpense(true);
    setPayrollError('');
    setIsPayrollModalOpen(true);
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

  const openDirectModal = (type: 'INGRESO' | 'GASTO', presetAccId?: string) => {
    if (personalAccounts.length === 0) {
      showBanner('info', 'Crea primero una Cuenta Personal.');
      openNewPersonalAccountModal();
      return;
    }
    const acc =
      personalAccounts.find((a) => a.id === presetAccId) || personalAccounts[0];
    setDirectType(type);
    setDirectAccId(acc.id);
    setDirectCurrency(acc.currency);
    setDirectAmount('');
    setDirectRate(String(bcvRate));
    setDirectDate(todayStr);
    setDirectCategory(type === 'INGRESO' ? 'Ingreso Personal' : 'Gasto Personal');
    setDirectDescription('');
    setDirectReference('');
    setDirectNotes('');
    setDirectError('');
    setIsDirectModalOpen(true);
  };

  // --- Submit Handlers ---
  const handleSavePersonalAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) {
      setAccError('Escribe un nombre para tu cuenta personal (Ej: Caja Personal $, Banesco Personal).');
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
      showBanner('success', `Cuenta personal "${accName.trim()}" actualizada.`);
    } else {
      addTreasuryAccount({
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
      showBanner(
        'success',
        `Cuenta personal "${accName.trim()}" creada. No suma en la Tesorería del negocio.`
      );
    }
    setIsAccountModalOpen(false);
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
    if (!directDescription.trim()) {
      setDirectError('Escribe una descripción para el movimiento.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setDirectError('Ingresa un monto válido mayor a 0.');
      return;
    }
    const res = recordPersonalDirectMovement({
      date: directDate || todayStr,
      accountId: directAccId,
      type: directType,
      category: directCategory.trim() || (directType === 'INGRESO' ? 'Ingreso Personal' : 'Gasto Personal'),
      description: directDescription.trim(),
      amountInput: amt,
      inputCurrency: directCurrency,
      bcvRate: rate,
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
      `${directType === 'INGRESO' ? 'Ingreso' : 'Retiro'} personal de ${formatUSD(res.movement.amountUSD)} registrado en ${res.account.name}.`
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
  }, [payrollAmount, payrollRate, payrollCurrency, bcvRate, treasuryAccounts, personalAccounts, payrollSourceId, payrollTargetId]);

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
  }, [settleDebt, settleAmount, settleRate, settleCurrency, bcvRate, treasuryAccounts, personalAccounts, settleSourceAccId]);

  return (
    <div className="space-y-6">
      {/* Header + Action Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cuenta Personal del Dueño
              </h2>
              <p className="text-xs text-slate-500">
                Excluida de la Tesorería y reportes del negocio · Recibe tus sueldos, cubre pagos del negocio generando deuda a tu favor y sáldala cuando recuperes caja
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewPersonalAccountModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            Nueva Cuenta Personal
          </button>
          <button
            type="button"
            onClick={() => openPayrollModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
            Cobrar Mi Sueldo
          </button>
          <button
            type="button"
            onClick={() => openBizPayModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <HandCoins className="w-3.5 h-3.5 text-amber-400" />
            Pagar Cuenta del Negocio
          </button>
          <button
            type="button"
            onClick={() => openDirectModal('GASTO')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
            Movimiento Personal
          </button>
        </div>
      </div>

      {/* 3-Column Summary KPIs */}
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
            <span>{personalAccounts.length} {personalAccounts.length === 1 ? 'cuenta personal' : 'cuentas personales'}</span>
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
              {activeOwnerDebts.length} {activeOwnerDebts.length === 1 ? 'deuda activa' : 'deudas activas'}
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

      {/* Section 1: Personal Accounts List */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tus Cuentas Personales</h3>
            <p className="text-xs text-slate-500">
              Cuentas separadas para recibir tu nómina y manejar tus fondos sin alterar el saldo operativo de la tienda
            </p>
          </div>
        </div>

        {personalAccounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              Aún no has creado ninguna cuenta personal
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crea tu cuenta personal (en Dólares, Bolívares o USDT) para recibir pagos de tu sueldo y cubrir cuentas del negocio dejando registro automático de la deuda a tu favor.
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

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => openPayrollModal(acc.id)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-900 cursor-pointer whitespace-nowrap"
                    >
                      + Cobrar Sueldo
                    </button>
                    <button
                      type="button"
                      onClick={() => openBizPayModal(acc.id)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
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
                Historial privado de sueldos recibidos, pagos cubiertos al negocio, reembolsos y movimientos personales
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={movSearch}
                onChange={(e) => setMovSearch(e.target.value)}
                placeholder="Buscar descripción, cuenta..."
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
              <option value="NOMINA_RECIBIDA">Sueldo / Nómina cobrada</option>
              <option value="PRESTAMO_A_NEGOCIO">Pago al negocio (Generó deuda)</option>
              <option value="COBRO_DEUDA_NEGOCIO">Reembolso de deuda cobrado</option>
              <option value="INGRESO_PERSONAL">Ingresos personales</option>
              <option value="RETIRO_PERSONAL">Retiros / Gastos personales</option>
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
                  return (
                    <tr key={mv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        <div>{mv.date}</div>
                        <div className="text-[10px] text-slate-400">{mv.movementNumber}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{mv.accountName}</div>
                        {mv.counterpartyAccountName && (
                          <div className="text-[11px] text-slate-500">
                            {isIncome ? 'Desde: ' : 'Hacia: '}
                            {mv.counterpartyAccountName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{mv.description}</div>
                        <div className="text-[11px] text-slate-500">
                          {mv.personalMovementKind
                            ? PERSONAL_KIND_LABEL[mv.personalMovementKind] || mv.category
                            : mv.category}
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
                onClick={() => setIsAccountModalOpen(false)}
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
                  onClick={() => setIsAccountModalOpen(false)}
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
                  Cobrar Mi Sueldo / Nómina
                </h3>
                <p className="text-xs text-slate-500">
                  Descuenta de Tesorería del negocio y deposita el pago en tu cuenta personal
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPayrollModalOpen(false)}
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

              {pendingPayrollCommitments.length > 0 && (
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
                  onClick={() => setIsPayrollModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Confirmar Pago de Sueldo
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
                        Sumar a deuda existente: {d.debtNumber} · {d.title} ({formatUSD(d.remainingAmountUSD)})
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
                    <span className="text-slate-600">Se descuenta de {bizPayPreview.acc.name}:</span>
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
      {/* MODAL 5: MOVIMIENTO PERSONAL DIRECTO                                */}
      {/* =================================================================== */}
      {isDirectModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Movimiento Personal</h3>
                <p className="text-xs text-slate-500">
                  Depósito o retiro personal (no genera deuda ni afecta al negocio)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDirectModalOpen(false)}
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
                    setDirectType('GASTO');
                    setDirectCategory('Gasto Personal');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    directType === 'GASTO'
                      ? 'bg-white text-rose-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Retiro / Gasto Personal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectType('INGRESO');
                    setDirectCategory('Ingreso Personal');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    directType === 'INGRESO'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ingreso Personal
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
                    Monto *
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción *
                </label>
                <input
                  type="text"
                  required
                  value={directDescription}
                  onChange={(e) => setDirectDescription(e.target.value)}
                  placeholder="Ej: Compra familiar, Depósito propio..."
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

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsDirectModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-amber-400" />
                  Guardar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
