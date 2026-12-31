import {
  AppUser,
  ServiceOrder,
  ServiceOrderPaymentConcept,
  ServiceOrderPaymentRecord,
  Technician,
  TechnicianDirectCollectionData,
  TechnicianDirectCollectionStatus,
  isRealMotorcyclePlate,
  isSeatCoverOrder,
  isSeatUpholsteryOrder,
} from '../types';
import { normalizeMatchText, matchesWorkerName, round2 } from './payrollAttendance';

export interface DirectCollectionCalcInput {
  collectedCurrency: 'USD' | 'BS';
  collectedAmountNative: number;
  rateApplied: number;
  commissionBaseUSD: number;
  commissionMode: 'PERCENT' | 'FIXED';
  commissionRatePct: number;
  commissionFixedUSD?: number;
  paymentConcept?: ServiceOrderPaymentConcept;
}

export interface DirectCollectionCalcResult {
  collectedAmountUSD: number;
  commissionAmountUSD: number;
  netDebtUSD: number;
  technicianCreditUSD: number;
  commissionCompensatedUSD: number;
}

export function computeDirectCollectionMath(
  input: DirectCollectionCalcInput
): DirectCollectionCalcResult {
  const safeRate =
    Number.isFinite(input.rateApplied) && input.rateApplied > 0 ? input.rateApplied : 1;
  const native = Math.max(0, Number(input.collectedAmountNative) || 0);
  const collectedAmountUSD = round2(
    input.collectedCurrency === 'BS' ? native / safeRate : native
  );

  if (input.paymentConcept === 'REPUESTOS') {
    return {
      collectedAmountUSD,
      commissionAmountUSD: 0,
      netDebtUSD: collectedAmountUSD,
      technicianCreditUSD: 0,
      commissionCompensatedUSD: 0,
    };
  }

  const baseUSD = Math.max(0, Number(input.commissionBaseUSD) || 0);
  const pct = Math.min(100, Math.max(0, Number(input.commissionRatePct) || 0));
  const fixed = Math.max(0, Number(input.commissionFixedUSD) || 0);

  const commissionAmountUSD = round2(
    input.commissionMode === 'FIXED' ? fixed : baseUSD * (pct / 100)
  );

  const netDebtUSD = round2(Math.max(0, collectedAmountUSD - commissionAmountUSD));
  const technicianCreditUSD = round2(Math.max(0, commissionAmountUSD - collectedAmountUSD));
  const commissionCompensatedUSD = round2(Math.min(collectedAmountUSD, commissionAmountUSD));

  return {
    collectedAmountUSD,
    commissionAmountUSD,
    netDebtUSD,
    technicianCreditUSD,
    commissionCompensatedUSD,
  };
}

export function deriveDirectCollectionStatus(
  dc: Pick<
    TechnicianDirectCollectionData,
    | 'netDebtUSD'
    | 'paidToBusinessUSD'
    | 'weeklyDeductedUSD'
    | 'sentToWeeklyPayrollWeekStart'
    | 'weeklyPayrollSettledAt'
    | 'reversedAt'
  >
): { status: TechnicianDirectCollectionStatus; remainingDebtUSD: number } {
  if (dc.reversedAt) {
    return { status: 'REVERSADO', remainingDebtUSD: 0 };
  }
  const net = round2(Math.max(0, Number(dc.netDebtUSD) || 0));
  if (net <= 0.009) {
    return { status: 'COMPENSADO', remainingDebtUSD: 0 };
  }
  const paid = round2(Math.max(0, Number(dc.paidToBusinessUSD) || 0));
  const deducted = round2(Math.max(0, Number(dc.weeklyDeductedUSD) || 0));
  const remainingDebtUSD = round2(Math.max(0, net - paid - deducted));

  if (remainingDebtUSD <= 0.009) {
    return {
      status: deducted >= paid && deducted > 0 ? 'DESCONTADO' : 'ABONADO',
      remainingDebtUSD: 0,
    };
  }
  if (dc.sentToWeeklyPayrollWeekStart && !dc.weeklyPayrollSettledAt) {
    return { status: 'EN_DESCUENTO_SEMANAL', remainingDebtUSD };
  }
  if (paid + deducted > 0.009) {
    return { status: 'PARCIAL', remainingDebtUSD };
  }
  return { status: 'PENDIENTE', remainingDebtUSD };
}

export interface WorkshopTechnicianDebtRow {
  order: ServiceOrder;
  payment: ServiceOrderPaymentRecord;
  dc: TechnicianDirectCollectionData;
}

export function extractWorkshopTechnicianDebts(
  serviceOrders: ServiceOrder[],
  options?: { includeReversed?: boolean }
): WorkshopTechnicianDebtRow[] {
  const includeReversed = options?.includeReversed ?? true;
  const rows: WorkshopTechnicianDebtRow[] = [];
  for (const order of serviceOrders) {
    const payments = Array.isArray(order.payments) ? order.payments : [];
    for (const payment of payments) {
      if (payment.destination !== 'TECNICO_DEUDA_USD' || !payment.directCollection) continue;
      if (!includeReversed && payment.directCollection.reversedAt) continue;
      const derived = deriveDirectCollectionStatus(payment.directCollection);
      rows.push({
        order,
        payment,
        dc: {
          ...payment.directCollection,
          status: derived.status,
          remainingDebtUSD: derived.remainingDebtUSD,
        },
      });
    }
  }
  return rows.sort((a, b) =>
    (b.dc.collectionDate || b.payment.date || '').localeCompare(
      a.dc.collectionDate || a.payment.date || ''
    )
  );
}

export interface TechnicianDebtSummary {
  technicianId: string;
  technicianName: string;
  technicianPhone?: string;
  totalOrders: number;
  activeOrders: number;
  totalCollectedUSD: number;
  totalCommissionUSD: number;
  totalNetDebtUSD: number;
  totalPaidUSD: number;
  totalWeeklyDeductedUSD: number;
  totalPendingUSD: number;
  totalInWeeklyPayrollUSD: number;
  totalCreditUSD: number;
}

export function summarizeDebtsByTechnician(
  rows: WorkshopTechnicianDebtRow[]
): TechnicianDebtSummary[] {
  const map = new Map<string, TechnicianDebtSummary>();
  for (const row of rows) {
    const { dc } = row;
    if (dc.status === 'REVERSADO') continue;
    const key = dc.technicianId || normalizeMatchText(dc.technicianName);
    let item = map.get(key);
    if (!item) {
      item = {
        technicianId: dc.technicianId,
        technicianName: dc.technicianName,
        technicianPhone: dc.technicianPhone,
        totalOrders: 0,
        activeOrders: 0,
        totalCollectedUSD: 0,
        totalCommissionUSD: 0,
        totalNetDebtUSD: 0,
        totalPaidUSD: 0,
        totalWeeklyDeductedUSD: 0,
        totalPendingUSD: 0,
        totalInWeeklyPayrollUSD: 0,
        totalCreditUSD: 0,
      };
      map.set(key, item);
    }
    item.totalOrders += 1;
    if (dc.remainingDebtUSD > 0.009) item.activeOrders += 1;
    item.totalCollectedUSD = round2(item.totalCollectedUSD + dc.collectedAmountUSD);
    item.totalCommissionUSD = round2(item.totalCommissionUSD + dc.commissionAmountUSD);
    item.totalNetDebtUSD = round2(item.totalNetDebtUSD + dc.netDebtUSD);
    item.totalPaidUSD = round2(item.totalPaidUSD + (dc.paidToBusinessUSD || 0));
    item.totalWeeklyDeductedUSD = round2(item.totalWeeklyDeductedUSD + (dc.weeklyDeductedUSD || 0));
    item.totalPendingUSD = round2(item.totalPendingUSD + dc.remainingDebtUSD);
    if (dc.status === 'EN_DESCUENTO_SEMANAL') {
      item.totalInWeeklyPayrollUSD = round2(item.totalInWeeklyPayrollUSD + dc.remainingDebtUSD);
    }
    item.totalCreditUSD = round2(item.totalCreditUSD + (dc.technicianCreditUSD || 0));
  }
  return Array.from(map.values()).sort((a, b) => b.totalPendingUSD - a.totalPendingUSD);
}

export function doesDebtMatchUser(
  dc: Pick<TechnicianDirectCollectionData, 'technicianId' | 'technicianName'>,
  user: Pick<AppUser, 'name' | 'linkedTechnicianId'>,
  technicians: Technician[] = []
): boolean {
  if (user.linkedTechnicianId && dc.technicianId && user.linkedTechnicianId === dc.technicianId) {
    return true;
  }
  if (matchesWorkerName(dc.technicianName, user.name)) {
    return true;
  }
  if (user.linkedTechnicianId) {
    const tech = technicians.find((t) => t.id === user.linkedTechnicianId);
    if (tech && matchesWorkerName(dc.technicianName, tech.name)) return true;
  }
  return false;
}

export function findMatchingUserForTechnician(
  techId: string,
  techName: string,
  users: AppUser[]
): AppUser | undefined {
  return (
    users.find((u) => u.linkedTechnicianId && u.linkedTechnicianId === techId) ||
    users.find((u) => u.role === 'EMPLEADO' && matchesWorkerName(techName, u.name))
  );
}

export function getDebtStatusLabel(status: TechnicianDirectCollectionStatus): string {
  switch (status) {
    case 'PENDIENTE':
      return 'Pendiente';
    case 'PARCIAL':
      return 'Abono parcial';
    case 'EN_DESCUENTO_SEMANAL':
      return 'En descuento semanal';
    case 'ABONADO':
      return 'Abonado / Entregado';
    case 'DESCONTADO':
      return 'Descontado en nómina';
    case 'COMPENSADO':
      return 'Compensado (comisión)';
    case 'REVERSADO':
      return 'Reversado';
    default:
      return status;
  }
}

export function getPaymentConceptLabel(concept?: ServiceOrderPaymentConcept): string {
  switch (concept) {
    case 'MANO_DE_OBRA':
      return 'Mano de obra';
    case 'REPUESTOS':
      return 'Repuestos';
    case 'GENERAL':
    default:
      return 'General';
  }
}

export interface WorkshopDebtDescription {
  conceptLabel: string;
  vehicleLabel: string;
  workSummary: string;
  extraNote: string;
  shortDetail: string;
}

/**
 * Generates a clear human-readable specification of what a technician's
 * direct workshop collection debt corresponds to (order, vehicle, work/services, parts, notes).
 */
export function describeWorkshopDebt(row: WorkshopTechnicianDebtRow): WorkshopDebtDescription {
  const { order, payment, dc } = row;
  const conceptLabel = getPaymentConceptLabel(dc.paymentConcept);

  const brandModel = [order.motorcycle?.brand, order.motorcycle?.model]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' ');
  const plate = isRealMotorcyclePlate(order.motorcycle?.plate)
    ? (order.motorcycle?.plate || '').trim().toUpperCase()
    : '';

  let vehicleLabel = '';
  if (isSeatCoverOrder(order)) {
    vehicleLabel = brandModel ? `Solo forro ${brandModel}` : 'Solo forro';
  } else if (isSeatUpholsteryOrder(order)) {
    vehicleLabel = brandModel ? `Asiento ${brandModel}` : 'Asiento';
  } else {
    vehicleLabel = brandModel ? (plate ? `${brandModel} (${plate})` : brandModel) : plate;
  }

  const partsList = Array.isArray(order.partsUsed)
    ? order.partsUsed
        .filter((p) => (p.name || '').trim())
        .map((p) => `${p.quantity > 1 ? `${p.quantity}x ` : ''}${p.name.trim()}`)
    : [];

  const servicesList = Array.isArray(order.servicesList)
    ? order.servicesList
        .map((s) => (s.name || '').trim())
        .filter(Boolean)
    : [];

  const workChunks: string[] = [];
  const seenWork = new Set<string>();
  const addWorkChunk = (raw?: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = normalizeMatchText(clean);
    if (!key || seenWork.has(key)) return;
    seenWork.add(key);
    workChunks.push(clean);
  };

  if (dc.paymentConcept === 'REPUESTOS') {
    if (partsList.length > 0) addWorkChunk(`Repuestos: ${partsList.join(', ')}`);
    addWorkChunk(order.reportedIssue);
  } else if (dc.paymentConcept === 'MANO_DE_OBRA') {
    if (servicesList.length > 0) addWorkChunk(servicesList.join(', '));
    addWorkChunk(order.reportedIssue);
    if (workChunks.length === 0) addWorkChunk(order.diagnosis);
  } else {
    if (servicesList.length > 0) addWorkChunk(servicesList.join(', '));
    addWorkChunk(order.reportedIssue);
    if (partsList.length > 0) addWorkChunk(`Repuestos: ${partsList.join(', ')}`);
    if (workChunks.length === 0) addWorkChunk(order.diagnosis);
  }

  const workSummary =
    workChunks.join(' · ') ||
    (order.serviceType ? order.serviceType : 'Trabajo de taller');

  const rawNote = (dc.notes || payment.notes || '').trim();
  const extraNote =
    rawNote && normalizeMatchText(rawNote) !== normalizeMatchText(workSummary) ? rawNote : '';

  const compactWork = workChunks[0] || order.serviceType || 'Trabajo de taller';
  const shortDetailParts = [
    order.orderNumber ? `#${order.orderNumber.replace(/^#/, '')}` : '',
    conceptLabel,
    order.customerName ? `Cliente: ${order.customerName}` : '',
    vehicleLabel,
    compactWork,
  ].filter(Boolean);

  return {
    conceptLabel,
    vehicleLabel,
    workSummary,
    extraNote,
    shortDetail: shortDetailParts.join(' · '),
  };
}
