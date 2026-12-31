import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { formatUSD, formatBs } from '../../utils/whatsapp';
import {
  buildTelegramDailySummaryMessage,
  isTelegramConfigured,
  sendTelegramMessage,
} from '../../utils/telegram';
import { round2 } from '../../utils/pricing';
import {
  buildProfitabilityReport,
  getVenezuelaTodayYMD,
  ProductProfitabilityItem,
  ProfitabilityPeriodPreset,
  simulateProfitabilityScenario,
  SimulationParams,
} from '../../utils/profitability';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  Landmark,
  Package,
  RefreshCw,
  RotateCcw,
  Send,
  Sliders,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';

type ProfitabilityTab = 'RESUMEN' | 'FLUJO_CAJA' | 'PRODUCTOS_CANALES' | 'MEJORAR';

const PERIOD_OPTIONS: Array<{ id: ProfitabilityPeriodPreset; label: string }> = [
  { id: 'HOY', label: 'Hoy' },
  { id: '7D', label: '7 días' },
  { id: 'MES_ACTUAL', label: 'Este mes' },
  { id: 'MES_ANTERIOR', label: 'Mes anterior' },
  { id: '3M', label: '3 meses' },
  { id: 'TODO', label: 'Todo' },
  { id: 'PERSONALIZADO', label: 'Rango' },
];

const DEFAULT_SIMULATION: SimulationParams = {
  priceAdjustmentPct: 4,
  volumeGrowthPct: 10,
  cogsReductionPct: 5,
  fixedExpenseReductionPct: 8,
  receivablesCollectionPct: 60,
};

export const ProfitabilityView: React.FC = () => {
  const {
    sales,
    serviceOrders,
    products,
    expenses,
    treasuryAccounts,
    treasuryMovements,
    treasuryCommitments,
    treasuryDebts,
    purchaseOrders,
    serviceCommissions,
    ordenesFabricacionForros,
    fichasForros,
    mlEntries,
    pendingCreditSales,
    settings,
    updateProduct,
    setCurrentView,
  } = useApp();

  const [activeTab, setActiveTab] = useState<ProfitabilityTab>('RESUMEN');
  const [periodPreset, setPeriodPreset] = useState<ProfitabilityPeriodPreset>('MES_ACTUAL');
  const todayYMD = getVenezuelaTodayYMD();
  const [customStart, setCustomStart] = useState<string>(() => `${todayYMD.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState<string>(() => todayYMD);

  // Real vs BCV valuation mode for P&L summary clarity
  const [valuationMode, setValuationMode] = useState<'REAL_DIVISAS' | 'CONTABLE_BCV'>('REAL_DIVISAS');

  // Simulator controls
  const [simParams, setSimParams] = useState<SimulationParams>(DEFAULT_SIMULATION);

  // Inline confirmation & feedback states (never window.confirm/alert)
  const [confirmBulkSync, setConfirmBulkSync] = useState(false);
  const [confirmSingleProductId, setConfirmSingleProductId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('success');
  const [isSendingTelegramSummary, setIsSendingTelegramSummary] = useState(false);

  const handleSendDailySummaryTelegram = async () => {
    if (!isTelegramConfigured(settings)) {
      setFeedbackTone('error');
      setFeedbackMessage(
        'Configura primero el Bot Token y el Chat ID de Telegram en Ajustes.'
      );
      return;
    }
    setIsSendingTelegramSummary(true);
    try {
      const text = buildTelegramDailySummaryMessage({
        dateYMD: todayYMD,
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
        setFeedbackTone('success');
        setFeedbackMessage('Resumen del día enviado a Telegram correctamente.');
      } else {
        setFeedbackTone('error');
        setFeedbackMessage(
          res.error || 'No se pudo enviar el resumen del día a Telegram.'
        );
      }
    } finally {
      setIsSendingTelegramSummary(false);
    }
  };

  const report = useMemo(
    () =>
      buildProfitabilityReport(
        {
          sales,
          serviceOrders,
          products,
          expenses,
          treasuryAccounts,
          treasuryMovements,
          treasuryCommitments,
          treasuryDebts,
          purchaseOrders,
          serviceCommissions,
          ordenesFabricacionForros,
          fichasForros,
          mlEntries,
          pendingCreditSales,
          settings,
        },
        periodPreset,
        customStart,
        customEnd
      ),
    [
      sales,
      serviceOrders,
      products,
      expenses,
      treasuryAccounts,
      treasuryMovements,
      treasuryCommitments,
      treasuryDebts,
      purchaseOrders,
      serviceCommissions,
      ordenesFabricacionForros,
      fichasForros,
      mlEntries,
      pendingCreditSales,
      settings,
      periodPreset,
      customStart,
      customEnd,
    ]
  );

  const simulation = useMemo(
    () => simulateProfitabilityScenario(report, simParams),
    [report, simParams]
  );

  const showToast = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => {
      setFeedbackMessage((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const handleBulkSyncLaggingPrices = () => {
    if (report.laggingFxProducts.length === 0) return;
    let updatedCount = 0;
    report.laggingFxProducts.forEach((item) => {
      const targetProd = products.find((p) => p.id === item.productId);
      if (!targetProd) return;
      const newSalePriceUSD = round2(item.suggestedPriceUSD);
      const newSalePriceRefUSD = round2(item.suggestedPriceRefUSD);
      const newSalePriceBsBcv = round2(newSalePriceUSD * report.bcvRate);
      if (newSalePriceUSD > targetProd.salePrice) {
        updateProduct(targetProd.id, {
          salePrice: newSalePriceUSD,
          salePriceRefUSD: newSalePriceRefUSD,
          salePriceBsBcv: newSalePriceBsBcv,
        });
        updatedCount += 1;
      }
    });
    setConfirmBulkSync(false);
    showToast(
      updatedCount > 0
        ? `Se actualizaron ${updatedCount} repuestos para proteger tu margen frente a la brecha BCV/USDT.`
        : 'Los precios ya estaban al día.'
    );
  };

  const handleApplySuggestedPrice = (item: ProductProfitabilityItem) => {
    const targetProd = products.find((p) => p.id === item.productId);
    if (!targetProd) return;
    const newSalePriceUSD = round2(item.suggestedPriceUSD);
    const newSalePriceRefUSD = round2(item.suggestedPriceRefUSD);
    const newSalePriceBsBcv = round2(newSalePriceUSD * report.bcvRate);
    updateProduct(targetProd.id, {
      salePrice: newSalePriceUSD,
      salePriceRefUSD: newSalePriceRefUSD,
      salePriceBsBcv: newSalePriceBsBcv,
    });
    setConfirmSingleProductId(null);
    showToast(
      `Precio de "${item.name}" actualizado a ${formatUSD(newSalePriceUSD)} (${formatBs(newSalePriceBsBcv)}).`
    );
  };

  const handleApplyRecommendedSimPreset = () => {
    const hasLag = report.laggingFxProducts.length > 0;
    const hasHighOverhead =
      report.realDivisasSalesUSD > 0 &&
      report.fixedOverheadUSD / report.realDivisasSalesUSD > 0.25;
    setSimParams({
      priceAdjustmentPct: hasLag ? Math.min(12, Math.max(3, Math.round(report.gapPct * 0.45))) : 3,
      volumeGrowthPct: report.slowMovingStockProducts.length > 0 ? 15 : 10,
      cogsReductionPct: 5,
      fixedExpenseReductionPct: hasHighOverhead ? 12 : 5,
      receivablesCollectionPct: report.pendingReceivablesUSD > 0 ? 80 : 0,
    });
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { Concepto: 'Período analizado', Valor_USD: report.range.label, Equivalente_Bs: '' },
      { Concepto: 'Tasa BCV / Tasa USDT', Valor_USD: `${report.bcvRate.toFixed(2)} / ${report.usdtRate.toFixed(2)}`, Equivalente_Bs: `Brecha ${report.gapPct.toFixed(2)}%` },
      { Concepto: 'Ventas Netas (USD-BCV)', Valor_USD: report.netSalesUSD, Equivalente_Bs: round2(report.netSalesUSD * report.bcvRate) },
      { Concepto: 'Ventas Reales en Divisas (ajustadas brecha)', Valor_USD: report.realDivisasSalesUSD, Equivalente_Bs: round2(report.realDivisasSalesUSD * report.bcvRate) },
      { Concepto: 'Costo de Mercancía Vendida (Reposición Divisas)', Valor_USD: report.cogsRealDivisasUSD, Equivalente_Bs: round2(report.cogsRealDivisasUSD * report.bcvRate) },
      { Concepto: 'Comisiones MercadoLibre', Valor_USD: report.mlCommissionsUSD, Equivalente_Bs: round2(report.mlCommissionsUSD * report.bcvRate) },
      { Concepto: 'Mano de Obra / Comisiones Técnicos', Valor_USD: report.technicianAndLaborCommissionsUSD, Equivalente_Bs: round2(report.technicianAndLaborCommissionsUSD * report.bcvRate) },
      { Concepto: 'Utilidad Bruta Real', Valor_USD: report.realGrossProfitUSD, Equivalente_Bs: round2(report.realGrossProfitUSD * report.bcvRate) },
      { Concepto: 'Margen Bruto Real %', Valor_USD: `${report.realGrossMarginPct.toFixed(2)}%`, Equivalente_Bs: '' },
      { Concepto: 'Alquiler y Condominio', Valor_USD: report.rentExpensesUSD, Equivalente_Bs: round2(report.rentExpensesUSD * report.bcvRate) },
      { Concepto: 'Sueldos, Nómina y Vales', Valor_USD: report.payrollExpensesUSD, Equivalente_Bs: round2(report.payrollExpensesUSD * report.bcvRate) },
      { Concepto: 'Materia Prima (Tapicería / Insumos)', Valor_USD: report.rawMaterialExpensesUSD, Equivalente_Bs: round2(report.rawMaterialExpensesUSD * report.bcvRate) },
      { Concepto: 'Total Gastos Operativos y Fijos', Valor_USD: report.totalOperatingExpensesUSD, Equivalente_Bs: round2(report.totalOperatingExpensesUSD * report.bcvRate) },
      { Concepto: 'Utilidad Neta Real', Valor_USD: report.realNetProfitUSD, Equivalente_Bs: round2(report.realNetProfitUSD * report.bcvRate) },
      { Concepto: 'Margen Neto Real %', Valor_USD: `${report.realNetMarginPct.toFixed(2)}%`, Equivalente_Bs: '' },
      { Concepto: 'Punto de Equilibrio en Ventas', Valor_USD: report.breakEvenSalesUSD, Equivalente_Bs: round2(report.breakEvenSalesUSD * report.bcvRate) },
      { Concepto: 'Entradas Reales de Tesorería', Valor_USD: report.cashInflowsUSD, Equivalente_Bs: round2(report.cashInflowsUSD * report.bcvRate) },
      { Concepto: 'Salidas Reales de Tesorería', Valor_USD: report.cashOutflowsUSD, Equivalente_Bs: round2(report.cashOutflowsUSD * report.bcvRate) },
      { Concepto: 'Flujo Neto de Caja', Valor_USD: report.netCashFlowUSD, Equivalente_Bs: round2(report.netCashFlowUSD * report.bcvRate) },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Rentabilidad');

    const channelRows = report.channels.map((ch) => ({
      Canal: ch.label,
      Operaciones: ch.ordersCount,
      Ventas_USD: ch.salesUSD,
      Ventas_Reales_Divisas: ch.realDivisasSalesUSD,
      Costo_Mercancia: ch.cogsUSD,
      Comisiones_ManoObra: ch.directFeesUSD,
      Utilidad_Bruta: ch.grossProfitUSD,
      Margen_Pct: ch.grossMarginPct,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(channelRows), 'Canales');

    const actionRows = report.actions.map((a) => ({
      Prioridad: a.priority,
      Area: a.category,
      Accion: a.title,
      Situacion_Actual: a.metricCurrent,
      Meta: a.metricTarget,
      Impacto_Estimado_USD: a.impactUSD,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(actionRows), 'Plan_Mejora');

    XLSX.writeFile(wb, `Reporte_Rentabilidad_${todayYMD}.xlsx`);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text(`${settings.commercialName || 'Servimotos'} — Reporte de Rentabilidad`, 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(80);
    doc.text(
      `Período: ${report.range.label} · BCV: Bs. ${report.bcvRate.toFixed(2)} · USDT: Bs. ${report.usdtRate.toFixed(2)} (Brecha ${report.gapPct.toFixed(1)}%)`,
      14,
      25
    );

    const lines: Array<[string, string]> = [
      ['Ventas Netas (Facturación USD-BCV)', formatUSD(report.netSalesUSD)],
      ['Ventas Reales en Divisas (Ajustado Brecha)', formatUSD(report.realDivisasSalesUSD)],
      ['Costo de Mercancía Vendida (Reposición)', `-${formatUSD(report.cogsRealDivisasUSD)}`],
      ['Comisiones ML + Mano de Obra Técnicos', `-${formatUSD(report.mlCommissionsUSD + report.technicianAndLaborCommissionsUSD)}`],
      ['Utilidad Bruta Real', `${formatUSD(report.realGrossProfitUSD)} (${report.realGrossMarginPct.toFixed(1)}%)`],
      ['Alquileres y Condominio', `-${formatUSD(report.rentExpensesUSD)}`],
      ['Sueldos, Nómina y Vales', `-${formatUSD(report.payrollExpensesUSD)}`],
      ['Materia Prima y Otros Gastos Operativos', `-${formatUSD(report.totalOperatingExpensesUSD - report.rentExpensesUSD - report.payrollExpensesUSD)}`],
      ['Utilidad Neta Real del Período', `${formatUSD(report.realNetProfitUSD)} (${report.realNetMarginPct.toFixed(1)}%)`],
      ['Punto de Equilibrio en Ventas', `${formatUSD(report.breakEvenSalesUSD)} (Cobertura ${report.breakEvenCoveragePct.toFixed(0)}%)`],
      ['Entradas Reales de Dinero (Tesorería)', formatUSD(report.cashInflowsUSD)],
      ['Salidas Reales de Dinero (Tesorería)', `-${formatUSD(report.cashOutflowsUSD)}`],
      ['Flujo Neto de Caja', formatUSD(report.netCashFlowUSD)],
      ['Liquidez Total Actual en Cuentas', formatUSD(report.totalTreasuryLiquidityUSD)],
      ['Cuentas por Cobrar / Deudas Activas', `${formatUSD(report.pendingReceivablesUSD)} / ${formatUSD(report.activeDebtsUSD)}`],
    ];

    let y = 36;
    doc.setTextColor(20);
    lines.forEach(([label, val], idx) => {
      if (idx === 4 || idx === 8 || idx === 12) {
        doc.setFont('helvetica', 'bold');
      } else {
        doc.setFont('helvetica', 'normal');
      }
      doc.text(label, 14, y);
      doc.text(val, 195, y, { align: 'right' });
      y += 7;
    });

    if (report.actions.length > 0) {
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Prioridades para Mejorar Rentabilidad', 14, y);
      y += 7;
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      report.actions.slice(0, 5).forEach((act, idx) => {
        const textLines = doc.splitTextToSize(
          `${idx + 1}. [${act.priority}] ${act.title} — Impacto est.: ${formatUSD(act.impactUSD)}`,
          180
        );
        doc.text(textLines, 14, y);
        y += textLines.length * 5 + 2;
      });
    }

    doc.save(`Rentabilidad_${todayYMD}.pdf`);
  };

  const displayedSales =
    valuationMode === 'REAL_DIVISAS' ? report.realDivisasSalesUSD : report.netSalesUSD;
  const displayedCogs =
    valuationMode === 'REAL_DIVISAS' ? report.cogsRealDivisasUSD : report.cogsNominalUSD;
  const displayedGrossProfit =
    valuationMode === 'REAL_DIVISAS' ? report.realGrossProfitUSD : report.grossProfitUSD;
  const displayedGrossMargin =
    valuationMode === 'REAL_DIVISAS' ? report.realGrossMarginPct : report.grossMarginPct;
  const displayedNetProfit =
    valuationMode === 'REAL_DIVISAS' ? report.realNetProfitUSD : report.netOperatingProfitUSD;
  const displayedNetMargin =
    valuationMode === 'REAL_DIVISAS' ? report.realNetMarginPct : report.netOperatingMarginPct;

  const hasPeriodActivity =
    report.activeSalesCount > 0 ||
    report.totalOperatingExpensesUSD > 0 ||
    report.cashInflowsUSD > 0 ||
    report.cashOutflowsUSD > 0;

  return (
    <div className="space-y-6">
      {/* Header & Period Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Análisis Financiero · Solo Administrador
            </p>
            <h1 className="text-2xl font-bold font-display text-slate-900 mt-0.5">
              Rentabilidad y Mejora del Negocio
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Consolidado de ventas, costos de reposición, gastos, alquileres, mano de obra y flujo real de Tesorería · BCV{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                Bs. {report.bcvRate.toFixed(2)}
              </span>{' '}
              · USDT{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                Bs. {report.usdtRate.toFixed(2)}
              </span>{' '}
              (Brecha{' '}
              <span className="font-mono font-semibold text-amber-700 tabular-nums">
                {report.gapPct >= 0 ? '+' : ''}
                {report.gapPct.toFixed(1)}%
              </span>
              )
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSendDailySummaryTelegram}
              disabled={isSendingTelegramSummary}
              className={`px-3.5 py-2 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isSendingTelegramSummary ? 'opacity-70 cursor-not-allowed' : ''
              }`}
              title="Enviar cuadre total del día en un solo mensaje a Telegram"
            >
              <Send className="w-4 h-4 text-sky-600" />
              <span>
                {isSendingTelegramSummary
                  ? 'Enviando...'
                  : 'Enviar Resumen del Día a Telegram'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>

        {/* Period Filter + Valuation Mode Toggle */}
        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PERIOD_OPTIONS.map((opt) => {
              const active = periodPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodPreset(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}

            {periodPreset === 'PERSONALIZADO' && (
              <div className="flex items-center gap-2 ml-1">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono text-slate-800 bg-white"
                />
                <span className="text-xs text-slate-400">a</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono text-slate-800 bg-white"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start xl:self-auto">
            <button
              type="button"
              onClick={() => setValuationMode('REAL_DIVISAS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                valuationMode === 'REAL_DIVISAS'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mide ventas y costos en poder adquisitivo real en divisas (ajustado por brecha BCV/USDT)"
            >
              Real en Divisas (USDT)
            </button>
            <button
              type="button"
              onClick={() => setValuationMode('CONTABLE_BCV')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                valuationMode === 'CONTABLE_BCV'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mide ventas y costos nominales facturados en USD a tasa BCV"
            >
              Contable (USD-BCV)
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'RESUMEN', label: 'Estado de Resultados', icon: BarChart3 },
              { id: 'FLUJO_CAJA', label: 'Flujo de Dinero (Tesorería)', icon: Landmark },
              { id: 'PRODUCTOS_CANALES', label: 'Canales y Productos', icon: Package },
              {
                id: 'MEJORAR',
                label: `Mejorar Rentabilidad (${report.actions.length})`,
                icon: Sliders,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors border ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {feedbackMessage && (
        <div
          className={`border rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
            feedbackTone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackTone === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFeedbackMessage(null);
              setFeedbackTone('success');
            }}
            className={`font-semibold cursor-pointer ${
              feedbackTone === 'error'
                ? 'text-rose-700 hover:text-rose-950'
                : 'text-emerald-700 hover:text-emerald-950'
            }`}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Empty Period Fallback Banner */}
      {!hasPeriodActivity && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-slate-900">
            No hay ventas, gastos ni movimientos registrados en "{report.range.label}"
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Puedes ampliar el rango de fechas o consultar el historial completo para analizar la rentabilidad acumulada del negocio.
          </p>
          <button
            type="button"
            onClick={() => setPeriodPreset('TODO')}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors"
          >
            Ver todo el historial
          </button>
        </div>
      )}

      {/* Top 4 KPIs (always visible when period has data or as reference) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>
              {valuationMode === 'REAL_DIVISAS' ? 'Ventas Reales (Divisas)' : 'Ventas Facturadas (BCV)'}
            </span>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-2">
            {formatUSD(displayedSales)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {report.activeSalesCount} oper. · {formatBs(displayedSales * report.bcvRate)}
          </p>
          {valuationMode === 'REAL_DIVISAS' && report.fxGapImpactOnSalesUSD > 0.05 && (
            <p className="text-[11px] text-amber-700 font-medium mt-1.5 font-mono tabular-nums">
              Nominal BCV: {formatUSD(report.netSalesUSD)} · Erosión brecha: -{formatUSD(report.fxGapImpactOnSalesUSD)}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Utilidad Bruta</span>
            <Coins className="w-4 h-4 text-slate-400" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              displayedGrossProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {formatUSD(displayedGrossProfit)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Margen bruto: <strong className="text-slate-800">{displayedGrossMargin.toFixed(1)}%</strong> · Costo direct.{' '}
            {formatUSD(displayedCogs + report.mlCommissionsUSD + report.technicianAndLaborCommissionsUSD)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Utilidad Neta del Período</span>
            {displayedNetProfit >= 0 ? (
              <ArrowUpRight className="w-4 h-4 text-emerald-600" />
            ) : (
              <ArrowDownRight className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              displayedNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatUSD(displayedNetProfit)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Margen neto: <strong className="text-slate-800">{displayedNetMargin.toFixed(1)}%</strong> · Gastos{' '}
            {formatUSD(report.totalOperatingExpensesUSD)}
          </p>
          {report.rawMaterialExpensesUSD > 0 && (
            <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
              Sin compra mat. prima stock: {formatUSD(report.netProfitExclRawMaterialStockingUSD)}
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Flujo Neto de Tesorería</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              report.netCashFlowUSD >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {report.netCashFlowUSD >= 0 ? '+' : ''}
            {formatUSD(report.netCashFlowUSD)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Entró {formatUSD(report.cashInflowsUSD)} · Salió {formatUSD(report.cashOutflowsUSD)}
          </p>
          <p className="text-[11px] text-slate-600 mt-1.5 font-mono tabular-nums">
            Caja y bancos actuales: <strong>{formatUSD(report.totalTreasuryLiquidityUSD)}</strong>
          </p>
        </div>
      </div>

      {/* TAB 1: ESTADO DE RESULTADOS */}
      {activeTab === 'RESUMEN' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* P&L Waterfall Statement */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Estado de Resultados ({valuationMode === 'REAL_DIVISAS' ? 'Valor Real en Divisas' : 'Contable USD-BCV'})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Desglose desde ingresos brutos hasta utilidad neta después de alquileres, nómina y costos
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums">{report.range.label}</span>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 font-semibold">Partida</th>
                      <th className="py-2 font-semibold text-right">Monto USD</th>
                      <th className="py-2 font-semibold text-right">Equiv. Bs</th>
                      <th className="py-2 font-semibold text-right">% Ventas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    <tr>
                      <td className="py-2.5 font-sans font-medium text-slate-800">
                        Ventas Brutas ({report.activeSalesCount} facturas)
                      </td>
                      <td className="py-2.5 text-right text-slate-900 font-semibold">
                        {formatUSD(report.grossSalesUSD)}
                      </td>
                      <td className="py-2.5 text-right text-slate-500">
                        {formatBs(report.grossSalesUSD * report.bcvRate)}
                      </td>
                      <td className="py-2.5 text-right text-slate-500">—</td>
                    </tr>
                    {report.discountsUSD > 0 && (
                      <tr>
                        <td className="py-2.5 font-sans text-slate-600 pl-3">
                          (-) Descuentos otorgados
                        </td>
                        <td className="py-2.5 text-right text-rose-700">
                          -{formatUSD(report.discountsUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          -{formatBs(report.discountsUSD * report.bcvRate)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">—</td>
                      </tr>
                    )}
                    {valuationMode === 'REAL_DIVISAS' && report.fxGapImpactOnSalesUSD > 0.05 && (
                      <tr>
                        <td className="py-2.5 font-sans text-amber-800 pl-3">
                          (-) Erosión cambiaria por cobros a tasa BCV vs USDT
                        </td>
                        <td className="py-2.5 text-right text-amber-800">
                          -{formatUSD(report.fxGapImpactOnSalesUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">—</td>
                        <td className="py-2.5 text-right text-amber-800">
                          {report.netSalesUSD > 0
                            ? `${((report.fxGapImpactOnSalesUSD / report.netSalesUSD) * 100).toFixed(1)}%`
                            : '0.0%'}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-slate-50/70">
                      <td className="py-2.5 font-sans font-bold text-slate-900">
                        (=) Ingresos Netos del Período
                      </td>
                      <td className="py-2.5 text-right font-bold text-slate-900">
                        {formatUSD(displayedSales)}
                      </td>
                      <td className="py-2.5 text-right text-slate-600">
                        {formatBs(displayedSales * report.bcvRate)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900">100.0%</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 font-sans text-slate-700 pl-3">
                        (-) Costo de mercancía y repuestos vendidos
                      </td>
                      <td className="py-2.5 text-right text-rose-700">
                        -{formatUSD(displayedCogs)}
                      </td>
                      <td className="py-2.5 text-right text-slate-500">
                        -{formatBs(displayedCogs * report.bcvRate)}
                      </td>
                      <td className="py-2.5 text-right text-slate-500">
                        {displayedSales > 0 ? `${((displayedCogs / displayedSales) * 100).toFixed(1)}%` : '0.0%'}
                      </td>
                    </tr>
                    {report.mlCommissionsUSD > 0 && (
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700 pl-3">
                          (-) Comisiones y cargos de MercadoLibre
                        </td>
                        <td className="py-2.5 text-right text-rose-700">
                          -{formatUSD(report.mlCommissionsUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          -{formatBs(report.mlCommissionsUSD * report.bcvRate)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          {displayedSales > 0
                            ? `${((report.mlCommissionsUSD / displayedSales) * 100).toFixed(1)}%`
                            : '0.0%'}
                        </td>
                      </tr>
                    )}
                    {report.technicianAndLaborCommissionsUSD > 0 && (
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700 pl-3">
                          (-) Comisiones de taller y mano de obra (corte/costura)
                        </td>
                        <td className="py-2.5 text-right text-rose-700">
                          -{formatUSD(report.technicianAndLaborCommissionsUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          -{formatBs(report.technicianAndLaborCommissionsUSD * report.bcvRate)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          {displayedSales > 0
                            ? `${((report.technicianAndLaborCommissionsUSD / displayedSales) * 100).toFixed(1)}%`
                            : '0.0%'}
                        </td>
                      </tr>
                    )}
                    <tr className="bg-slate-50">
                      <td className="py-2.5 font-sans font-bold text-slate-900">
                        (=) Utilidad Bruta
                      </td>
                      <td
                        className={`py-2.5 text-right font-bold ${
                          displayedGrossProfit >= 0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {formatUSD(displayedGrossProfit)}
                      </td>
                      <td className="py-2.5 text-right text-slate-600">
                        {formatBs(displayedGrossProfit * report.bcvRate)}
                      </td>
                      <td className="py-2.5 text-right font-bold text-slate-900">
                        {displayedGrossMargin.toFixed(1)}%
                      </td>
                    </tr>
                    {report.expenseBuckets.map((bucket) => (
                      <tr key={bucket.id}>
                        <td className="py-2 font-sans text-slate-700 pl-3">
                          (-) {bucket.label}{' '}
                          <span className="text-slate-400">({bucket.count})</span>
                        </td>
                        <td className="py-2 text-right text-rose-700">
                          -{formatUSD(bucket.amountUSD)}
                        </td>
                        <td className="py-2 text-right text-slate-500">
                          -{formatBs(bucket.amountBs)}
                        </td>
                        <td className="py-2 text-right text-slate-500">
                          {displayedSales > 0
                            ? `${((bucket.amountUSD / displayedSales) * 100).toFixed(1)}%`
                            : '0.0%'}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-900 text-white">
                      <td className="py-3 px-2 font-sans font-bold rounded-l-lg">
                        (=) Utilidad Neta Operativa
                      </td>
                      <td
                        className={`py-3 text-right font-bold ${
                          displayedNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatUSD(displayedNetProfit)}
                      </td>
                      <td className="py-3 text-right text-slate-300">
                        {formatBs(displayedNetProfit * report.bcvRate)}
                      </td>
                      <td className="py-3 px-2 text-right font-bold rounded-r-lg">
                        {displayedNetMargin.toFixed(1)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Column: Break-even + Expense Structure + Pending Fixed Obligations */}
            <div className="lg:col-span-5 space-y-6">
              {/* Break-Even Gauge */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Punto de Equilibrio y Cobertura de Gastos
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ventas mínimas necesarias para cubrir alquileres, sueldos y gastos fijos del período
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Punto de Equilibrio
                    </span>
                    <span className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5 block">
                      {formatUSD(report.breakEvenSalesUSD)}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-semibold text-slate-500 block">
                      Cobertura Lograda
                    </span>
                    <span
                      className={`text-lg font-bold font-mono tabular-nums mt-0.5 block ${
                        report.breakEvenCoveragePct >= 100 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {report.breakEvenCoveragePct.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-3 bg-slate-100 rounded-md overflow-hidden border border-slate-200">
                    <div
                      className={`h-full transition-all ${
                        report.breakEvenCoveragePct >= 100 ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, report.breakEvenCoveragePct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                    {report.breakEvenSalesUSD <= 0
                      ? 'Sin gastos operativos registrados o margen bruto en 0%.'
                      : report.realDivisasSalesUSD >= report.breakEvenSalesUSD
                        ? `Superávit sobre equilibrio: +${formatUSD(report.realDivisasSalesUSD - report.breakEvenSalesUSD)}`
                        : `Faltan ${formatUSD(report.breakEvenSalesUSD - report.realDivisasSalesUSD)} en ventas reales para equilibrar costos`}
                  </p>
                </div>

                {report.unpaidCommitmentsInMonthUSD > 0 && (
                  <div className="pt-3 border-t border-slate-100 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-800">
                        Compromisos fijos aún pendientes en el período
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {report.unpaidRentCommitmentsUSD > 0
                          ? `Incluye ${formatUSD(report.unpaidRentCommitmentsUSD)} en alquileres programados por pagar.`
                          : 'Nómina y gastos fijos agendados en Tesorería aún sin liquidar.'}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-amber-700 tabular-nums shrink-0">
                      {formatUSD(report.unpaidCommitmentsInMonthUSD)}
                    </span>
                  </div>
                )}
              </div>

              {/* Expense Weight Breakdown */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Peso de Gastos y Alquileres
                  </h3>
                  <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                    {formatUSD(report.totalOperatingExpensesUSD)}
                  </span>
                </div>
                {report.expenseBuckets.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No hay gastos operativos registrados en este período.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {report.expenseBuckets.map((b) => (
                      <div key={b.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 font-medium truncate pr-2">{b.label}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                            {formatUSD(b.amountUSD)}{' '}
                            <span className="text-slate-400">({b.shareOfExpensesPct.toFixed(0)}%)</span>
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-slate-800"
                            style={{ width: `${Math.min(100, Math.max(2, b.shareOfExpensesPct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Daily Profitability Bar Chart */}
          {report.dailyTrend.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Evolución Diaria: Ventas vs Costos y Gastos
                  </h3>
                  <p className="text-xs text-slate-500">
                    Últimos {Math.min(20, report.dailyTrend.length)} días con actividad en el período
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-slate-900 inline-block rounded-xs" /> Ventas
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-amber-500 inline-block rounded-xs" /> Costos + Gastos
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto pb-2">
                {(() => {
                  const slice = report.dailyTrend.slice(-20);
                  const maxVal = Math.max(
                    1,
                    ...slice.map((d) => Math.max(d.salesUSD, d.cogsAndFeesUSD + d.expensesUSD))
                  );
                  return (
                    <div className="min-w-[540px] flex items-end gap-2 h-44 pt-4 border-b border-slate-200">
                      {slice.map((d) => {
                        const costTotal = d.cogsAndFeesUSD + d.expensesUSD;
                        const salesPct = Math.round((d.salesUSD / maxVal) * 100);
                        const costPct = Math.round((costTotal / maxVal) * 100);
                        return (
                          <div
                            key={d.date}
                            className="flex-1 flex flex-col items-center justify-end h-full group"
                            title={`${d.label}: Ventas ${formatUSD(d.salesUSD)} · Costos/Gastos ${formatUSD(costTotal)} · Neto ${formatUSD(d.netProfitUSD)}`}
                          >
                            <div className="w-full flex items-end justify-center gap-1 flex-1">
                              <div
                                className="w-2.5 sm:w-3 bg-slate-900 rounded-t-xs transition-all"
                                style={{ height: `${Math.max(d.salesUSD > 0 ? 4 : 0, salesPct)}%` }}
                              />
                              <div
                                className="w-2.5 sm:w-3 bg-amber-500 rounded-t-xs transition-all"
                                style={{ height: `${Math.max(costTotal > 0 ? 4 : 0, costPct)}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 mt-1.5 tabular-nums">
                              {d.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FLUJO DE CAJA REAL (TESORERÍA) */}
      {activeTab === 'FLUJO_CAJA' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <span className="text-xs font-semibold text-slate-500">Entradas Reales de Dinero</span>
              <p className="text-2xl font-bold font-mono text-emerald-700 tabular-nums mt-2">
                +{formatUSD(report.cashInflowsUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                {report.cashInflowsPendingSettlementUSD > 0
                  ? `Por acreditar POS: ${formatUSD(report.cashInflowsPendingSettlementUSD)}`
                  : formatBs(report.cashInflowsUSD * report.bcvRate)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <span className="text-xs font-semibold text-slate-500">Salidas Reales de Dinero</span>
              <p className="text-2xl font-bold font-mono text-rose-700 tabular-nums mt-2">
                -{formatUSD(report.cashOutflowsUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Proveedores, gastos, alquileres y deudas
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <span className="text-xs font-semibold text-slate-500">Cuentas por Cobrar / Deudas</span>
              <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-2">
                {formatUSD(report.pendingReceivablesUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Vencido: <strong className="text-rose-700">{formatUSD(report.overdueReceivablesUSD)}</strong> · Deudas:{' '}
                {formatUSD(report.activeDebtsUSD)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <span className="text-xs font-semibold text-slate-500">Capital en Inventario Físico</span>
              <p className="text-2xl font-bold font-mono text-slate-900 tabular-nums mt-2">
                {formatUSD(report.inventoryValueAtCostUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                Valor potencial venta: {formatUSD(report.inventoryValueAtSaleUSD)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Cash Flow Detail Table */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Entradas y Salidas de Efectivo y Bancos
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Excluye transferencias internas y conversiones de Bs a USD/USDT para evitar doble conteo
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 font-semibold">Concepto de Caja</th>
                      <th className="py-2 font-semibold text-right">Movs.</th>
                      <th className="py-2 font-semibold text-right">Monto USD</th>
                      <th className="py-2 font-semibold text-right">Equiv. Bs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {report.cashFlowLines.map((line) => (
                      <tr key={line.id}>
                        <td className="py-2.5 font-sans text-slate-800">
                          <span
                            className={`font-semibold mr-1.5 ${
                              line.direction === 'INFLOW' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {line.direction === 'INFLOW' ? '(+)' : '(-)'}
                          </span>
                          {line.label}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">{line.count}</td>
                        <td
                          className={`py-2.5 text-right font-semibold ${
                            line.direction === 'INFLOW' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {line.direction === 'INFLOW' ? '+' : '-'}
                          {formatUSD(line.amountUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-500">
                          {formatBs(line.amountBs)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-900 text-white">
                      <td className="py-3 px-2 font-sans font-bold rounded-l-lg" colSpan={2}>
                        (=) Flujo Neto de Dinero en {report.range.label}
                      </td>
                      <td
                        className={`py-3 text-right font-bold ${
                          report.netCashFlowUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {report.netCashFlowUSD >= 0 ? '+' : ''}
                        {formatUSD(report.netCashFlowUSD)}
                      </td>
                      <td className="py-3 px-2 text-right text-slate-300 rounded-r-lg">
                        {formatBs(report.netCashFlowUSD * report.bcvRate)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {report.internalTransfersAndFxVolumeUSD > 0 && (
                <p className="text-[11px] text-slate-500 font-mono tabular-nums pt-2 border-t border-slate-100">
                  Nota: Se movieron adicionalmente {formatUSD(report.internalTransfersAndFxVolumeUSD)} en transferencias internas entre cuentas o compra/venta de divisas (neutro en caja total).
                </p>
              )}
            </div>

            {/* Current Account Balances */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Saldos Actuales en Tesorería
                </h3>
                <button
                  type="button"
                  onClick={() => setCurrentView('admin_tesoreria')}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-900 cursor-pointer flex items-center gap-1"
                >
                  <span>Ir a Tesorería</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {treasuryAccounts.map((acc) => (
                  <div key={acc.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{acc.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {acc.institution || acc.group} · {acc.currency}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="font-bold text-slate-900">{formatUSD(acc.balanceUSD)}</p>
                      {acc.currency === 'BS' && (
                        <p className="text-[11px] text-slate-500">{formatBs(acc.nativeBalance)}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700">Liquidez Total Consolidada</span>
                <span className="font-mono text-base text-slate-900 tabular-nums">
                  {formatUSD(report.totalTreasuryLiquidityUSD)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CANALES Y PRODUCTOS */}
      {activeTab === 'PRODUCTOS_CANALES' && (
        <div className="space-y-6">
          {/* Channel Breakdown Table */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Rentabilidad por Canal de Venta
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compara márgenes reales después de costo de reposición, comisiones MercadoLibre y mano de obra de taller/tapicería
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 font-semibold">Canal</th>
                    <th className="py-2 font-semibold text-right">Oper.</th>
                    <th className="py-2 font-semibold text-right">Ventas Reales</th>
                    <th className="py-2 font-semibold text-right">Costo Merc.</th>
                    <th className="py-2 font-semibold text-right">Comis. / M.O.</th>
                    <th className="py-2 font-semibold text-right">Utilidad Bruta</th>
                    <th className="py-2 font-semibold text-right">Margen</th>
                    <th className="py-2 font-semibold text-right">Ticket Prom.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {report.channels.map((ch) => (
                    <tr key={ch.channelId}>
                      <td className="py-2.5 font-sans font-semibold text-slate-800">{ch.label}</td>
                      <td className="py-2.5 text-right text-slate-600">{ch.ordersCount}</td>
                      <td className="py-2.5 text-right text-slate-900 font-semibold">
                        {formatUSD(ch.realDivisasSalesUSD)}
                      </td>
                      <td className="py-2.5 text-right text-slate-600">{formatUSD(ch.cogsUSD)}</td>
                      <td className="py-2.5 text-right text-slate-600">{formatUSD(ch.directFeesUSD)}</td>
                      <td
                        className={`py-2.5 text-right font-bold ${
                          ch.grossProfitUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatUSD(ch.grossProfitUSD)}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-slate-900">
                        {ch.grossMarginPct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 text-right text-slate-600">
                        {formatUSD(ch.avgTicketUSD)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Low Margin / Lagging FX Products with 1-Click Price Adjustment */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Artículos con Margen Crítico o Precio Rezagado (&lt; 18% margen real)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Repuestos cuya utilidad real en divisas cae por debajo del 18% o tiene brecha BCV/USDT sin ajustar
                </p>
              </div>
              {report.laggingFxProducts.length > 0 && (
                <div>
                  {!confirmBulkSync ? (
                    <button
                      type="button"
                      onClick={() => setConfirmBulkSync(true)}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl cursor-pointer transition-colors flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sincronizar {report.laggingFxProducts.length} precios rezagados</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 bg-amber-50 border border-amber-300 rounded-xl px-3 py-1.5 text-xs">
                      <span className="font-semibold text-amber-950">¿Confirmar ajuste masivo?</span>
                      <button
                        type="button"
                        onClick={handleBulkSyncLaggingPrices}
                        className="px-2.5 py-1 bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBulkSync(false)}
                        className="px-2 py-1 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {report.lowMarginProducts.length === 0 && report.laggingFxProducts.length === 0 ? (
              <p className="text-xs text-emerald-700 font-medium py-3">
                No se detectaron artículos vendidos o en stock con margen real inferior al 18%.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 font-semibold">Repuesto / SKU</th>
                      <th className="py-2 font-semibold text-right">Stock</th>
                      <th className="py-2 font-semibold text-right">Vendidos</th>
                      <th className="py-2 font-semibold text-right">Costo Ref.</th>
                      <th className="py-2 font-semibold text-right">Precio Actual</th>
                      <th className="py-2 font-semibold text-right">Margen Real</th>
                      <th className="py-2 font-semibold text-right">Sugerido (30%)</th>
                      <th className="py-2 font-semibold text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {(report.lowMarginProducts.length > 0
                      ? report.lowMarginProducts
                      : report.laggingFxProducts.slice(0, 12)
                    ).map((item) => (
                      <tr key={item.productId}>
                        <td className="py-2.5 font-sans">
                          <p className="font-semibold text-slate-800">{item.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.sku} · {item.category}
                            {item.isBsLaggingRef ? ' · Rezagado BCV/USDT' : ''}
                          </p>
                        </td>
                        <td className="py-2.5 text-right text-slate-700">{item.stock}</td>
                        <td className="py-2.5 text-right text-slate-700">{item.unitsSold}</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {formatUSD(item.unitReferenceCostUSD)}
                        </td>
                        <td className="py-2.5 text-right text-slate-900 font-semibold">
                          {formatUSD(item.currentSalePriceUSD)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-bold ${
                            item.realMarginPct <= 0 ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {item.realMarginPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right text-emerald-700 font-bold">
                          {formatUSD(item.suggestedPriceUSD)}
                        </td>
                        <td className="py-2.5 text-right font-sans">
                          {item.suggestedPriceUSD > item.currentSalePriceUSD + 0.05 ? (
                            confirmSingleProductId === item.productId ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleApplySuggestedPrice(item)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmSingleProductId(null)}
                                  className="px-2 py-1 text-slate-500 hover:text-slate-800 text-[11px] cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmSingleProductId(item.productId)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                Aplicar precio
                              </button>
                            )
                          ) : (
                            <span className="text-[11px] text-slate-400">Al día</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Profitable Products */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Top Productos con Mayor Utilidad Real
              </h3>
              {report.topProfitableProducts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No hay productos vendidos con costo asignado en este período.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.topProfitableProducts.slice(0, 8).map((p) => (
                    <div key={p.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {p.unitsSold} unds · Ventas {formatUSD(p.realRevenueDivisasUSD)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="font-bold text-emerald-700">+{formatUSD(p.realProfitUSD)}</p>
                        <p className="text-[11px] text-slate-500">{p.realMarginPct.toFixed(1)}% margen</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Slow-Moving Tied-Up Capital */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Capital Inmovilizado (Stock Sin Ventas en Período)
                </h3>
                <button
                  type="button"
                  onClick={() => setCurrentView('admin_mayorista')}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-900 cursor-pointer"
                >
                  Configurar Mayorista
                </button>
              </div>
              {report.slowMovingStockProducts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  No hay inventario con capital alto inmovilizado en este período.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.slowMovingStockProducts.slice(0, 8).map((p) => (
                    <div key={p.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Stock: {p.stock} unds · Costo unit. {formatUSD(p.unitReferenceCostUSD)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="font-bold text-slate-900">{formatUSD(p.capitalTiedUSD)}</p>
                        <p className="text-[11px] text-slate-500">0 ventas</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MEJORAR RENTABILIDAD (DIAGNÓSTICO + SIMULADOR) */}
      {activeTab === 'MEJORAR' && (
        <div className="space-y-6">
          {/* Actionable Diagnostics Ranked by Impact */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Diagnóstico Priorizado para Mejorar Rentabilidad
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Oportunidades detectadas directamente en tus ventas, precios, gastos, alquileres y cuentas por cobrar
                </p>
              </div>
              <div className="text-left sm:text-right font-mono tabular-nums">
                <span className="text-[11px] text-slate-500 block font-sans font-semibold">
                  Potencial total detectado
                </span>
                <span className="text-lg font-bold text-emerald-700">
                  +{formatUSD(report.totalEstimatedMonthlyUpsideUSD)}
                </span>
              </div>
            </div>

            {report.actions.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-slate-900">
                  Estructura financiera saludable en este período
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  No se detectaron fugas críticas de margen por brecha cambiaria, gastos fijos excesivos ni saldos vencidos. Usa el simulador inferior para probar metas de crecimiento.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {report.actions.map((act) => (
                  <div
                    key={act.id}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
                        <span
                          className={
                            act.priority === 'ALTA'
                              ? 'text-rose-700'
                              : act.priority === 'MEDIA'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          Prioridad {act.priority}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500">{act.impactLabel}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">{act.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{act.summary}</p>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono tabular-nums pt-1">
                        <span className="text-slate-600">
                          Actual: <strong className="text-slate-900">{act.metricCurrent}</strong>
                        </span>
                        <span className="text-emerald-700">
                          Objetivo: <strong>{act.metricTarget}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
                      <div className="font-mono tabular-nums lg:text-right">
                        <span className="text-[11px] text-slate-500 font-sans block">Impacto est.</span>
                        <span className="text-lg font-bold text-emerald-700">
                          +{formatUSD(act.impactUSD)}
                        </span>
                      </div>

                      {act.actionType === 'SYNC_FX_PRICES' && (
                        <div>
                          {!confirmBulkSync ? (
                            <button
                              type="button"
                              onClick={() => setConfirmBulkSync(true)}
                              className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl cursor-pointer transition-colors flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Sincronizar precios ahora</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-2 bg-amber-50 border border-amber-300 rounded-xl px-3 py-1.5 text-xs">
                              <button
                                type="button"
                                onClick={handleBulkSyncLaggingPrices}
                                className="px-2.5 py-1 bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmBulkSync(false)}
                                className="text-slate-600 font-semibold cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {act.actionType === 'NAVIGATE' && act.targetView && (
                        <button
                          type="button"
                          onClick={() => setCurrentView(act.targetView!)}
                          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl cursor-pointer transition-colors flex items-center gap-1.5"
                        >
                          <span>Gestionar módulo</span>
                          <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive What-If Profit Simulator */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Simulador Interactivo "¿Qué pasa si...?"
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ajusta precios, volumen de ventas, costos de compra o gastos fijos y observa en tiempo real el impacto en tu utilidad neta
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyRecommendedSimPreset}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold text-xs rounded-xl cursor-pointer transition-colors"
                >
                  Cargar meta recomendada
                </button>
                <button
                  type="button"
                  onClick={() => setSimParams({ priceAdjustmentPct: 0, volumeGrowthPct: 0, cogsReductionPct: 0, fixedExpenseReductionPct: 0, receivablesCollectionPct: 0 })}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Sliders */}
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      1. Ajuste promedio de precios / corrección de brecha
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {simParams.priceAdjustmentPct >= 0 ? '+' : ''}
                      {simParams.priceAdjustmentPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-10}
                    max={25}
                    step={1}
                    value={simParams.priceAdjustmentPct}
                    onChange={(e) =>
                      setSimParams((prev) => ({
                        ...prev,
                        priceAdjustmentPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      2. Incremento en volumen de ventas (combos / recompra)
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {simParams.volumeGrowthPct >= 0 ? '+' : ''}
                      {simParams.volumeGrowthPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-10}
                    max={40}
                    step={1}
                    value={simParams.volumeGrowthPct}
                    onChange={(e) =>
                      setSimParams((prev) => ({
                        ...prev,
                        volumeGrowthPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      3. Ahorro en costos de proveedores / materia prima
                    </span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      -{simParams.cogsReductionPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={simParams.cogsReductionPct}
                    onChange={(e) =>
                      setSimParams((prev) => ({
                        ...prev,
                        cogsReductionPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      4. Optimización de gastos operativos y fijos
                    </span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      -{simParams.fixedExpenseReductionPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    value={simParams.fixedExpenseReductionPct}
                    onChange={(e) =>
                      setSimParams((prev) => ({
                        ...prev,
                        fixedExpenseReductionPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-800">
                      5. Cobranza de cuentas por cobrar pendientes ({formatUSD(report.pendingReceivablesUSD)})
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {simParams.receivablesCollectionPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={simParams.receivablesCollectionPct}
                    onChange={(e) =>
                      setSimParams((prev) => ({
                        ...prev,
                        receivablesCollectionPct: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Comparison Output */}
              <div className="lg:col-span-6 space-y-4">
                <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-bold text-amber-400 block">
                      Impacto Proyectado en Utilidad
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-400">
                      {simulation.monthlyExtraProfitUSD >= 0 ? '+' : ''}
                      {formatUSD(simulation.monthlyExtraProfitUSD)} / mes
                    </p>
                    <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                      {formatBs(simulation.monthlyExtraProfitUSD * report.bcvRate)} · Caja liberada por cobranzas:{' '}
                      {formatUSD(simulation.cashUnlockedReceivablesUSD)}
                    </p>
                  </div>
                  {simulation.monthlyExtraProfitUSD >= 0 ? (
                    <TrendingUp className="w-8 h-8 text-emerald-400 shrink-0" />
                  ) : (
                    <TrendingDown className="w-8 h-8 text-rose-400 shrink-0" />
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-200">
                        <th className="py-2 font-semibold">Indicador ({report.range.label})</th>
                        <th className="py-2 font-semibold text-right">Actual</th>
                        <th className="py-2 font-semibold text-right">Simulado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700">Ventas Reales</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {formatUSD(simulation.baselineSalesUSD)}
                        </td>
                        <td className="py-2.5 text-right font-bold text-slate-900">
                          {formatUSD(simulation.simulatedSalesUSD)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700">Costos Directos y Comisiones</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {formatUSD(simulation.baselineCogsAndDirectUSD)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {formatUSD(simulation.simulatedCogsAndDirectUSD)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700">Gastos Operativos y Alquileres</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {formatUSD(simulation.baselineExpensesUSD)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {formatUSD(simulation.simulatedExpensesUSD)}
                        </td>
                      </tr>
                      <tr className="bg-slate-50">
                        <td className="py-2.5 font-sans font-bold text-slate-900">Utilidad Neta</td>
                        <td
                          className={`py-2.5 text-right font-bold ${
                            simulation.baselineNetProfitUSD >= 0 ? 'text-slate-900' : 'text-rose-700'
                          }`}
                        >
                          {formatUSD(simulation.baselineNetProfitUSD)}
                        </td>
                        <td
                          className={`py-2.5 text-right font-bold ${
                            simulation.simulatedNetProfitUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatUSD(simulation.simulatedNetProfitUSD)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700">Margen Neto %</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {simulation.baselineNetMarginPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 text-right font-bold text-emerald-700">
                          {simulation.simulatedNetMarginPct.toFixed(1)}%
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-sans text-slate-700">Nuevo Punto de Equilibrio</td>
                        <td className="py-2.5 text-right text-slate-600">
                          {formatUSD(report.breakEvenSalesUSD)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {formatUSD(simulation.simulatedBreakEvenUSD)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
