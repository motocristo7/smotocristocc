import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Scissors,
  Layers,
  Package,
  Factory,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  ChevronRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Copy,
  RefreshCw,
  Calendar,
  Wallet,
  AlertTriangle,
  Camera,
  Upload,
  Link2,
  Loader2,
  Image as ImageIcon,
  ZoomIn,
  Landmark,
  Store,
  BookmarkCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  Insumo,
  InsumoUnidad,
  InsumoCategoria,
  FichaForro,
  FichaForroMaterial,
  OrdenFabricacion,
  TreasuryAccount,
  ExpensePaymentCurrency,
  ExpensePaymentMethod,
  calculateFichaForroBreakdown,
  calculateSuggestedSalePriceFromMargin,
  getInsumoCostoPorConsumoUSD,
  getInsumoConsumoUnitLabel,
} from '../../types';
import { getLocalTodayISO } from '../../utils/taskNotifications';
import { uploadImageToGoogleDrive } from '../../services/storageService';
import {
  normalizeImageUrl,
  getDisplayImageUrl,
  extractFirstHttpUrl,
  isGoogleDriveFolderUrl,
  getGoogleDriveFallbackCandidates,
} from '../../utils/imageUrl';

type CostingSubTab = 'insumos' | 'fichas' | 'lotes';
type PayrollRangePreset = 'this_week' | 'last_week' | 'last_30' | 'custom';

const UNIDAD_LABELS: Record<InsumoUnidad, string> = {
  metro: 'Metro',
  cono: 'Cono',
  unidad: 'Unidad',
};

const CATEGORIA_LABELS: Record<InsumoCategoria, string> = {
  semicuero: 'Semicuero',
  hilo: 'Hilo',
  vivo: 'Vivo / Ribete',
  elastico: 'Elástico',
  empaque: 'Empaque',
  otro: 'Otro',
};

const CATEGORIA_DEFAULTS: Record<
  InsumoCategoria,
  { unidad: InsumoUnidad; rendimiento: string; defaultNeta: string; defaultMerma: string }
> = {
  semicuero: { unidad: 'metro', rendimiento: '1', defaultNeta: '0.35', defaultMerma: '10' },
  hilo: { unidad: 'cono', rendimiento: '1500', defaultNeta: '18', defaultMerma: '5' },
  vivo: { unidad: 'metro', rendimiento: '1', defaultNeta: '1.2', defaultMerma: '5' },
  elastico: { unidad: 'metro', rendimiento: '1', defaultNeta: '0.5', defaultMerma: '5' },
  empaque: { unidad: 'unidad', rendimiento: '1', defaultNeta: '1', defaultMerma: '0' },
  otro: { unidad: 'unidad', rendimiento: '1', defaultNeta: '1', defaultMerma: '0' },
};

const MARGIN_PRESETS = [30, 40, 50, 60];

const formatUSD = (n: number, decimals = 2) =>
  `$${(Number.isFinite(n) ? n : 0).toFixed(decimals)}`;

const formatBs = (usd: number, bcvRate: number) =>
  `Bs. ${((Number.isFinite(usd) ? usd : 0) * (bcvRate || 0)).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatQty = (n: number) =>
  (Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000).toLocaleString('es-VE', {
    maximumFractionDigits: 3,
  });

function getISOWeekBounds(offsetWeeks = 0): { start: string; end: string } {
  const now = new Date();
  const localDay = now.getDay(); // 0=Sun .. 6=Sat
  const diffToMonday = (localDay === 0 ? -6 : 1 - localDay) + offsetWeeks * 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const toISO = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0'
    )}`;
  return { start: toISO(monday), end: toISO(sunday) };
}

function getLastNDaysBounds(days: number): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  const toISO = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0'
    )}`;
  return { start: toISO(start), end: toISO(now) };
}

function mapTreasuryAccountToExpensePayment(acc?: TreasuryAccount): {
  paymentCurrencyType: ExpensePaymentCurrency;
  paymentMethod: ExpensePaymentMethod;
} {
  if (!acc) {
    return {
      paymentCurrencyType: 'EFECTIVO_USD',
      paymentMethod: 'Efectivo en Dólares ($)',
    };
  }
  if (acc.currency === 'USDT') {
    return {
      paymentCurrencyType: 'USDT',
      paymentMethod: 'USDT (Binance Pay)',
    };
  }
  if (acc.currency === 'USD') {
    return {
      paymentCurrencyType: 'EFECTIVO_USD',
      paymentMethod: 'Efectivo en Dólares ($)',
    };
  }
  if (acc.group === 'EFECTIVO') {
    return {
      paymentCurrencyType: 'EFECTIVO_BS',
      paymentMethod: 'Efectivo Bs',
    };
  }
  return {
    paymentCurrencyType: 'BS',
    paymentMethod: 'Bolívares (Transferencia / Pago Móvil)',
  };
}

function formatTreasuryAccountNative(acc: TreasuryAccount, nativeAmount: number): string {
  const safe = Number(nativeAmount) || 0;
  if (acc.currency === 'BS') {
    return `Bs. ${safe.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (acc.currency === 'USDT') {
    return `${safe.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} USDT`;
  }
  return `$${safe.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getDefaultTreasuryAccountId(accounts: TreasuryAccount[]): string {
  if (accounts.length === 0) return '';
  return (
    accounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO')?.id ||
    accounts.find((a) => a.currency === 'USD')?.id ||
    accounts[0].id
  );
}

interface FieldHelpSpec {
  description: string;
  example?: string;
}

const FIELD_HELP: Record<string, FieldHelpSpec> = {
  // Modal 1: Materia Prima (Insumos)
  ins_categoria: {
    description:
      'Elige qué tipo de material vas a registrar. Al seleccionarlo, el sistema sugiere automáticamente la unidad y el rendimiento más común para ese material.',
    example: 'Elige "Semicuero (Rollo)" para telas/cuerinas o "Hilo (Cono)" para hilos de coser.',
  },
  ins_nombre: {
    description:
      'Escribe un nombre claro para reconocer rápido este material en tus recetas. Incluye color, textura o grosor si tienes varios parecidos.',
    example: 'Semicuero Negro Antideslizante, Semicuero Rojo Liso o Hilo Nylon #40 Negro.',
  },
  ins_unidad: {
    description:
      'Es la forma en la que tu proveedor te vende este material cuando lo compras.',
    example:
      '"Metro" para semicuero, vivo o elástico; "Cono" para hilo; "Unidad" para bolsas o etiquetas.',
  },
  ins_rendimiento: {
    description:
      'Indica cuánto material aprovechable trae 1 sola unidad de compra. Esto permite calcular cuánto cuesta exactamente cada metro o pieza que gastas en un forro.',
    example:
      'Si compras semicuero por metro, coloca 1. Si compras un cono de hilo que trae 1500 metros, coloca 1500.',
  },
  ins_costo: {
    description:
      'Cuánto pagas en dólares por 1 unidad de compra (1 metro, 1 cono completo o 1 bolsa). Si algún día sube el precio y lo actualizas aquí, todos los modelos que usen este material se recalculan solos.',
    example: 'Si el metro de semicuero vale $6.50, escribe 6.50. Si el cono de hilo vale $4.50, escribe 4.50.',
  },
  ins_stock: {
    description:
      'Cantidad disponible actualmente en el taller, medida en la unidad que se consume al fabricar (metros o unidades). Cada lote fabricado descontará de aquí automáticamente.',
    example:
      'Si tienes 30 metros de semicuero escribe 30. Si tienes 2 conos de hilo de 1500 m cada uno, escribe 3000.',
  },
  ins_stock_min: {
    description:
      'Cantidad mínima a partir de la cual el sistema te avisará en color naranja que queda poco material y debes comprar más. Es opcional.',
    example: 'Escribe 5 si quieres aviso cuando te queden 5 metros de semicuero o menos.',
  },
  ins_proveedor: {
    description:
      'Nombre de la tienda o distribuidor donde compras este material. Puedes elegir un proveedor guardado o escribir uno nuevo y marcar la casilla para guardarlo para futuras compras.',
    example: 'Textil Centro o Distribuidora El Hilo.',
  },
  ins_compra_tesoreria: {
    description:
      'Cuando estás ingresando material recién comprado, activa esta opción para elegir de qué cuenta de Tesorería salió el dinero. Se creará automáticamente el registro en Gastos del Negocio y se descontará el saldo de esa cuenta.',
    example: 'Si pagaste $120 de la Caja Efectivo USD o de Banco Banesco Bs, selecciónala aquí.',
  },
  ins_foto: {
    description:
      'Agrega una foto real del rollo de semicuero, cono de hilo, vivo, elástico o bolsa para identificar el color y la textura al instante. Puedes tomar una foto, subirla desde tu dispositivo o pegar un enlace de imagen.',
    example: 'Foto de cerca de la textura antideslizante del semicuero o del tono exacto del hilo.',
  },

  // Modal 2: Reponer Stock
  restock_modo: {
    description:
      'Elige si prefieres anotar cuántos conos/paquetes completos compraste (el sistema los multiplica solos por su rendimiento) o ingresar directamente la cantidad en metros/unidades.',
  },
  restock_cantidad: {
    description:
      'Escribe cuánto material nuevo llegó al taller para sumarlo a tu existencia actual.',
    example: 'Si compraste 25 metros de semicuero escribe 25. Si compraste 2 conos de hilo escribe 2.',
  },
  restock_proveedor: {
    description:
      'Selecciona el proveedor a quien compraste este material o escribe uno nuevo y guárdalo para futuras reposiciones.',
  },
  restock_tesoreria: {
    description:
      'Elige la cuenta de Tesorería desde la cual se pagó esta compra. Al confirmar, se registrará automáticamente en Gastos del Negocio y se descontará de la cuenta seleccionada.',
  },

  // Modal 3: Ficha Técnica (Receta de Modelo)
  ficha_modelo: {
    description:
      'Nombre exacto del modelo de moto o estilo de forro que vas a fabricar con esta receta.',
    example: 'Bera SBR 150, Empire Horse II o Empire TX 200 Bicolor.',
  },
  ficha_materiales: {
    description:
      'Aquí armas la lista de materiales que gasta 1 solo forro de este modelo. Usa "+ Semicuero", "+ Hilo" u "+ Otro insumo" para agregar cada material.',
    example: 'Un forro normalmente lleva semicuero, hilo y opcionalmente vivo, elástico y bolsa.',
  },
  ficha_mat_insumo: {
    description:
      'Selecciona el material exacto de tu catálogo de materia prima que utiliza este modelo.',
  },
  ficha_mat_cant: {
    description:
      'Cantidad neta de material que gasta 1 solo forro medido en el molde, sin contar desperdicios.',
    example: '0.35 m (35 cm) de semicuero, 18 m de hilo o 1 bolsa de empaque.',
  },
  ficha_mat_merma: {
    description:
      'Porcentaje extra de material que se pierde en retazos, bordes o sobrantes al cortar. Incluir merma protege tus ganancias.',
    example: '10 (10%) para semicuero por recortes, 5 (5%) para hilo y 0 para empaques.',
  },
  ficha_corte: {
    description:
      'Pago en dólares para la persona que corta la tela por cada 1 forro de este modelo.',
    example: 'Si pagas 50 centavos por pieza cortada, escribe 0.50.',
  },
  ficha_costura: {
    description:
      'Pago en dólares para el costurero por coser y armar cada 1 forro de este modelo.',
    example: 'Escribe 1.00 para un modelo sencillo o 1.50 para un modelo bicolor con vivo.',
  },
  ficha_cif: {
    description:
      'CIF significa "Costos Indirectos de Fabricación". Es un pequeño monto por forro para cubrir gastos del taller: luz, agujas, aceite, desgaste de máquinas o alquiler.',
    example: 'Suele colocarse entre 0.20 y 0.50 USD por forro (o 0 si no deseas sumarlo).',
  },
  ficha_margen: {
    description:
      'Porcentaje de ganancia libre que deseas ganar sobre el precio de venta. El sistema te sugiere el precio en USD y Bolívares automáticamente, o puedes cambiar a "Ingresar manual".',
    example: 'Con 45% de margen, si fabricar el forro cuesta $4.00, el sistema sugiere venderlo en ~$7.27.',
  },
  ficha_producto: {
    description:
      'Conecta esta ficha con el producto listo para la venta en tu inventario de tienda. Al fabricar un lote, las unidades se sumarán directo allí. Es opcional.',
    example: 'Si el producto aún no existe en tienda, déjalo sin vincular y créalo luego con un clic.',
  },
  ficha_notas: {
    description:
      'Indicaciones o recordatorios de confección para el cortador y costurero. Es opcional.',
    example: 'Doble costura reforzada en esquinas con vivo rojo y goma gruesa.',
  },

  // Modal 4: Orden de Producción (Lote)
  lote_fecha: {
    description:
      'Día en que se fabricó o terminó este lote. Se usa para calcular el Resumen de Pago Semanal por Destajo.',
  },
  lote_ficha: {
    description:
      'Selecciona el modelo de forro (de tus Fichas Técnicas) que se fabricó en esta tanda.',
  },
  lote_cantidad: {
    description:
      'Número total de forros terminados en este lote. El sistema multiplicará materiales y pagos por esta cantidad.',
    example: 'Si hicieron una tanda de 12 forros Bera SBR, escribe 12.',
  },
  lote_cortador: {
    description:
      'Persona encargada de cortar las piezas del lote. Puedes elegirla de tus técnicos registrados o escribir su nombre directo; su pago se sumará al resumen semanal.',
  },
  lote_costurero: {
    description:
      'Persona encargada de coser el lote. Si la misma persona cortó y cosió, escribe el mismo nombre en ambas casillas y el sistema le sumará ambos pagos.',
  },
  lote_integracion: {
    description:
      'Marca qué procesos quieres automatizar al guardar este lote: descontar semicuero/hilo de tu stock de materia prima, sumar los forros listos a tu inventario de tienda y enviar los pagos al módulo de Comisiones.',
  },
  lote_notas: {
    description:
      'Nota libre sobre el destino o detalles de este lote para consultarlo luego. Es opcional.',
    example: 'Lote para reposición de mostrador o pedido especial cliente mayorista.',
  },
};

const INSUMO_HELP_KEYS = [
  'ins_foto',
  'ins_categoria',
  'ins_nombre',
  'ins_unidad',
  'ins_rendimiento',
  'ins_costo',
  'ins_stock',
  'ins_stock_min',
  'ins_proveedor',
  'ins_compra_tesoreria',
];

const FICHA_HELP_KEYS = [
  'ficha_modelo',
  'ficha_materiales',
  'ficha_mat_cant',
  'ficha_mat_merma',
  'ficha_corte',
  'ficha_costura',
  'ficha_cif',
  'ficha_margen',
  'ficha_producto',
  'ficha_notas',
];

const LOTE_HELP_KEYS = [
  'lote_fecha',
  'lote_ficha',
  'lote_cantidad',
  'lote_cortador',
  'lote_costurero',
  'lote_integracion',
  'lote_notas',
];

interface FieldLabelHelpProps {
  helpKey: string;
  label: React.ReactNode;
  openMap: Record<string, boolean>;
  onToggle: (key: string) => void;
  compact?: boolean;
  labelClassName?: string;
}

const FieldLabelHelp: React.FC<FieldLabelHelpProps> = ({
  helpKey,
  label,
  openMap,
  onToggle,
  compact = false,
  labelClassName,
}) => {
  const spec = FIELD_HELP[helpKey];
  const isOpen = Boolean(openMap[helpKey]);

  return (
    <div className={compact ? 'mb-0.5' : 'mb-1'}>
      <div className="flex items-center justify-between gap-1.5">
        <label
          className={
            labelClassName ||
            (compact
              ? 'block text-[10px] font-medium text-slate-500'
              : 'block text-xs font-semibold text-slate-700')
          }
        >
          {label}
        </label>
        {spec && (
          <button
            type="button"
            onClick={() => onToggle(helpKey)}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Ocultar instructivo del campo' : 'Ver instructivo del campo'}
            title={isOpen ? 'Clic para ocultar explicación' : 'Clic para ver qué llenar aquí'}
            className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-medium transition-colors shrink-0 ${
              isOpen
                ? 'bg-sky-100 text-sky-800'
                : 'text-slate-400 hover:text-sky-700 hover:bg-sky-50'
            }`}
          >
            <HelpCircle className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            {!compact && <span className="hidden sm:inline">{isOpen ? 'Ocultar' : 'Ayuda'}</span>}
          </button>
        )}
      </div>

      {spec && isOpen && (
        <div className="mt-1.5 mb-1.5 p-2.5 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
          <div className="space-y-1">
            <p>{spec.description}</p>
            {spec.example && (
              <p className="text-sky-900">
                <strong className="font-semibold">Ejemplo:</strong> {spec.example}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onToggle(helpKey)}
            className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
            aria-label="Cerrar ayuda"
            title="Cerrar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

interface ResilientInsumoPhotoProps {
  url: string;
  alt: string;
  className?: string;
  fallbackSize?: number;
}

const ResilientInsumoPhoto: React.FC<ResilientInsumoPhotoProps> = ({
  url,
  alt,
  className = 'w-full h-full object-cover',
  fallbackSize = 800,
}) => {
  const candidates = useMemo(() => {
    const primary = getDisplayImageUrl(url);
    const driveFallbacks = getGoogleDriveFallbackCandidates(url, fallbackSize);
    const normalized = normalizeImageUrl(url);
    const list = [primary, ...driveFallbacks, normalized].filter(Boolean);
    return Array.from(new Set(list));
  }, [url, fallbackSize]);

  const [idx, setIdx] = useState(0);
  const [failed, setFailed] = useState(false);

  // Reset attempt index when url changes
  const prevUrlRef = useRef(url);
  if (prevUrlRef.current !== url) {
    prevUrlRef.current = url;
    if (idx !== 0) setIdx(0);
    if (failed) setFailed(false);
  }

  if (failed || candidates.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
        <ImageIcon className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={candidates[idx]}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => {
        if (idx + 1 < candidates.length) {
          setIdx(idx + 1);
        } else {
          setFailed(true);
        }
      }}
    />
  );
};

export const SeatCoverCostingPanel: React.FC = () => {
  const {
    insumosForros,
    fichasForros,
    ordenesFabricacionForros,
    products,
    technicians,
    settings,
    treasuryAccounts,
    initializeDefaultTreasuryAccounts,
    addExpense,
    suppliers,
    materialSuppliers,
    addMaterialSupplier,
    deleteMaterialSupplier,
    addInsumo,
    updateInsumo,
    adjustInsumoStock,
    deleteInsumo,
    addFichaForro,
    updateFichaForro,
    syncFichaToProductInventory,
    deleteFichaForro,
    addOrdenFabricacion,
    deleteOrdenFabricacion,
  } = useApp();

  const bcvRate = settings.bcvRate || 0;

  const [subTab, setSubTab] = useState<CostingSubTab>('insumos');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoriaFilter, setCategoriaFilter] = useState<'all' | InsumoCategoria>('all');
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(
    null
  );

  // Interactive click-to-toggle instructional help state
  const [openHelpMap, setOpenHelpMap] = useState<Record<string, boolean>>({});
  const [showOverviewGuide, setShowOverviewGuide] = useState(false);

  const toggleHelpKey = (key: string) => {
    setOpenHelpMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isHelpGroupOpen = (keys: string[]) => keys.every((k) => Boolean(openHelpMap[k]));

  const toggleHelpGroup = (keys: string[]) => {
    const allOpen = keys.every((k) => Boolean(openHelpMap[k]));
    setOpenHelpMap((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        next[k] = !allOpen;
      });
      return next;
    });
  };

  const resetModalHelp = (keys: string[]) => {
    setOpenHelpMap((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        delete next[k];
      });
      return next;
    });
  };

  // Confirm delete dialog state (never window.confirm)
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'insumo' | 'ficha' | 'lote';
    id: string;
    label: string;
    warning?: string;
  } | null>(null);

  // ==================== INSUMO MODAL, QUICK PRICE & RESTOCK STATE ====================
  const [isInsumoModalOpen, setIsInsumoModalOpen] = useState(false);
  const [editingInsumo, setEditingInsumo] = useState<Insumo | null>(null);
  const [insCategoria, setInsCategoria] = useState<InsumoCategoria>('semicuero');
  const [insNombre, setInsNombre] = useState('');
  const [insUnidad, setInsUnidad] = useState<InsumoUnidad>('metro');
  const [insRendimiento, setInsRendimiento] = useState('1');
  const [insCosto, setInsCosto] = useState('');
  const [insStock, setInsStock] = useState('0');
  const [insStockMin, setInsStockMin] = useState('');
  const [insProveedor, setInsProveedor] = useState('');
  const [insSaveSupplier, setInsSaveSupplier] = useState(true);
  const [insRecordExpense, setInsRecordExpense] = useState(true);
  const [insExpenseDate, setInsExpenseDate] = useState(getLocalTodayISO());
  const [insTreasuryAccountId, setInsTreasuryAccountId] = useState('');
  const [insExpenseTotalUSD, setInsExpenseTotalUSD] = useState('');
  const [insExpenseTotalManual, setInsExpenseTotalManual] = useState(false);
  const [insExpenseReference, setInsExpenseReference] = useState('');
  const [insImagenUrl, setInsImagenUrl] = useState('');
  const [insPhotoUploading, setInsPhotoUploading] = useState(false);
  const [insPhotoError, setInsPhotoError] = useState<string | null>(null);
  const [showInsPhotoLinkBox, setShowInsPhotoLinkBox] = useState(false);
  const [insPhotoLinkInput, setInsPhotoLinkInput] = useState('');
  const insPhotoFileInputRef = useRef<HTMLInputElement>(null);
  const insPhotoCameraInputRef = useRef<HTMLInputElement>(null);

  // Full-size photo preview lightbox
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Quick inline price edit
  const [quickEditInsumoId, setQuickEditInsumoId] = useState<string | null>(null);
  const [quickEditPrice, setQuickEditPrice] = useState('');

  // Restock modal
  const [restockTarget, setRestockTarget] = useState<Insumo | null>(null);
  const [restockUnits, setRestockUnits] = useState('1');
  const [restockMode, setRestockMode] = useState<'compra' | 'consumo'>('compra');
  const [restockProveedor, setRestockProveedor] = useState('');
  const [restockSaveSupplier, setRestockSaveSupplier] = useState(true);
  const [restockRecordExpense, setRestockRecordExpense] = useState(true);
  const [restockDate, setRestockDate] = useState(getLocalTodayISO());
  const [restockTreasuryAccountId, setRestockTreasuryAccountId] = useState('');
  const [restockTotalUSD, setRestockTotalUSD] = useState('');
  const [restockTotalManual, setRestockTotalManual] = useState(false);
  const [restockUpdateUnitCost, setRestockUpdateUnitCost] = useState(false);
  const [restockReference, setRestockReference] = useState('');

  // ==================== FICHA FORRO MODAL STATE ====================
  const [isFichaModalOpen, setIsFichaModalOpen] = useState(false);
  const [editingFicha, setEditingFicha] = useState<FichaForro | null>(null);
  const [fichaModelo, setFichaModelo] = useState('');
  const [fichaMateriales, setFichaMateriales] = useState<
    Array<{ insumoId: string; cantidadNeta: string; porcentajeMerma: string }>
  >([]);
  const [fichaPagoCorte, setFichaPagoCorte] = useState('');
  const [fichaPagoCostura, setFichaPagoCostura] = useState('');
  const [fichaCostoIndirecto, setFichaCostoIndirecto] = useState('');
  const [fichaMargenPct, setFichaMargenPct] = useState('45');
  const [fichaPrecioManual, setFichaPrecioManual] = useState('');
  const [fichaAutoPriceFromMargin, setFichaAutoPriceFromMargin] = useState(true);
  const [fichaProductoId, setFichaProductoId] = useState('');
  const [fichaNotas, setFichaNotas] = useState('');

  // ==================== ORDEN DE FABRICACIÓN (LOTE) MODAL STATE ====================
  const [isLoteModalOpen, setIsLoteModalOpen] = useState(false);
  const [loteFecha, setLoteFecha] = useState(getLocalTodayISO());
  const [loteFichaId, setLoteFichaId] = useState('');
  const [loteCantidad, setLoteCantidad] = useState('10');
  const [loteCortadorId, setLoteCortadorId] = useState('');
  const [loteCortadorNombre, setLoteCortadorNombre] = useState('');
  const [loteCostureroId, setLoteCostureroId] = useState('');
  const [loteCostureroNombre, setLoteCostureroNombre] = useState('');
  const [loteDescontarMP, setLoteDescontarMP] = useState(true);
  const [loteSumarProductos, setLoteSumarProductos] = useState(true);
  const [loteProductoId, setLoteProductoId] = useState('__AUTO_CREATE__');
  const [loteSyncCommissions, setLoteSyncCommissions] = useState(true);
  const [loteNotas, setLoteNotas] = useState('');

  // Detail viewer for a batch order
  const [viewingLote, setViewingLote] = useState<OrdenFabricacion | null>(null);

  // Weekly piecework payroll filter state
  const thisWeekBounds = useMemo(() => getISOWeekBounds(0), []);
  const [payrollPreset, setPayrollPreset] = useState<PayrollRangePreset>('this_week');
  const [payrollStart, setPayrollStart] = useState(thisWeekBounds.start);
  const [payrollEnd, setPayrollEnd] = useState(thisWeekBounds.end);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5500);
  };

  const activeTechnicians = useMemo(
    () => technicians.filter((t) => t.active !== false),
    [technicians]
  );

  // Products prioritized for upholstery/seat covers first
  const sortedFinishedProducts = useMemo(() => {
    const isCoverProduct = (p: { category?: string; name?: string }) =>
      (p.category || '').toLowerCase().includes('tapic') ||
      (p.name || '').toLowerCase().includes('forro');
    return [...products].sort((a, b) => {
      const aMatch = isCoverProduct(a) ? 0 : 1;
      const bMatch = isCoverProduct(b) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [products]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const insumoById = useMemo(
    () => new Map(insumosForros.map((i) => [i.id, i])),
    [insumosForros]
  );

  // Saved & known material suppliers for dropdown selection
  const savedMaterialSupplierSet = useMemo(
    () => new Set(materialSuppliers.map((s) => s.trim().toLowerCase())),
    [materialSuppliers]
  );

  const supplierChoices = useMemo(() => {
    const result: string[] = [];
    const seen = new Set<string>();
    const addChoice = (raw?: string) => {
      const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result.push(cleaned);
    };
    materialSuppliers.forEach(addChoice);
    suppliers.forEach((s) => addChoice(s.name));
    insumosForros.forEach((i) => addChoice(i.proveedor));
    return result.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [materialSuppliers, suppliers, insumosForros]);

  // Map how many fichas use each insumo
  const insumoUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    fichasForros.forEach((f) => {
      const seen = new Set<string>();
      f.materiales.forEach((m) => {
        if (!seen.has(m.insumoId)) {
          seen.add(m.insumoId);
          counts.set(m.insumoId, (counts.get(m.insumoId) || 0) + 1);
        }
      });
    });
    return counts;
  }, [fichasForros]);

  // Live breakdowns for all fichas
  const fichasWithBreakdown = useMemo(
    () =>
      fichasForros.map((ficha) => ({
        ficha,
        breakdown: calculateFichaForroBreakdown(ficha, insumosForros),
      })),
    [fichasForros, insumosForros]
  );

  // Active payroll date window
  const activePayrollRange = useMemo(() => {
    if (payrollPreset === 'this_week') return getISOWeekBounds(0);
    if (payrollPreset === 'last_week') return getISOWeekBounds(-1);
    if (payrollPreset === 'last_30') return getLastNDaysBounds(30);
    return { start: payrollStart, end: payrollEnd };
  }, [payrollPreset, payrollStart, payrollEnd]);

  // Aggregated weekly piecework (destajo) summary per worker
  const weeklyPayrollSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        nombre: string;
        lotesCount: number;
        piezasCortadas: number;
        pagoCorteUSD: number;
        piezasCosidas: number;
        pagoCosturaUSD: number;
        totalPagarUSD: number;
      }
    >();

    const inRange = ordenesFabricacionForros.filter((o) => {
      const d = (o.fecha || '').slice(0, 10);
      if (!d) return false;
      if (activePayrollRange.start && d < activePayrollRange.start) return false;
      if (activePayrollRange.end && d > activePayrollRange.end) return false;
      return true;
    });

    const addEntry = (
      name: string,
      role: 'corte' | 'costura',
      qty: number,
      amountUSD: number,
      loteId: string,
      seenLotesByWorker: Map<string, Set<string>>
    ) => {
      const cleanName = (name || '').trim();
      if (!cleanName) return;
      const key = cleanName.toLowerCase();
      if (!seenLotesByWorker.has(key)) seenLotesByWorker.set(key, new Set());
      const seenSet = seenLotesByWorker.get(key)!;
      const isNewLoteForWorker = !seenSet.has(loteId);
      seenSet.add(loteId);

      const existing = map.get(key) || {
        key,
        nombre: cleanName,
        lotesCount: 0,
        piezasCortadas: 0,
        pagoCorteUSD: 0,
        piezasCosidas: 0,
        pagoCosturaUSD: 0,
        totalPagarUSD: 0,
      };
      if (isNewLoteForWorker) existing.lotesCount += 1;
      if (role === 'corte') {
        existing.piezasCortadas += qty;
        existing.pagoCorteUSD = Math.round((existing.pagoCorteUSD + amountUSD) * 100) / 100;
      } else {
        existing.piezasCosidas += qty;
        existing.pagoCosturaUSD = Math.round((existing.pagoCosturaUSD + amountUSD) * 100) / 100;
      }
      existing.totalPagarUSD =
        Math.round((existing.pagoCorteUSD + existing.pagoCosturaUSD) * 100) / 100;
      map.set(key, existing);
    };

    const seenLotesByWorker = new Map<string, Set<string>>();
    inRange.forEach((orden) => {
      const ficha = fichasForros.find((f) => f.id === orden.fichaForroId);
      const cutTotal =
        typeof orden.pagoCorteTotalUSD === 'number'
          ? orden.pagoCorteTotalUSD
          : Math.round((ficha?.pagoCorteUSD || 0) * orden.cantidadFabricada * 100) / 100;
      const sewTotal =
        typeof orden.pagoCosturaTotalUSD === 'number'
          ? orden.pagoCosturaTotalUSD
          : Math.round((ficha?.pagoCosturaUSD || 0) * orden.cantidadFabricada * 100) / 100;

      addEntry(
        orden.cortadorNombre,
        'corte',
        orden.cantidadFabricada,
        cutTotal,
        orden.id,
        seenLotesByWorker
      );
      addEntry(
        orden.costureroNombre,
        'costura',
        orden.cantidadFabricada,
        sewTotal,
        orden.id,
        seenLotesByWorker
      );
    });

    const rows = Array.from(map.values()).sort((a, b) => b.totalPagarUSD - a.totalPagarUSD);
    const totalCorteUSD = Math.round(rows.reduce((s, r) => s + r.pagoCorteUSD, 0) * 100) / 100;
    const totalCosturaUSD = Math.round(rows.reduce((s, r) => s + r.pagoCosturaUSD, 0) * 100) / 100;
    const totalGeneralUSD = Math.round((totalCorteUSD + totalCosturaUSD) * 100) / 100;
    const totalPiezasLotes = inRange.reduce((s, o) => s + (o.cantidadFabricada || 0), 0);

    return {
      rows,
      lotesInRangeCount: inRange.length,
      totalPiezasLotes,
      totalCorteUSD,
      totalCosturaUSD,
      totalGeneralUSD,
    };
  }, [ordenesFabricacionForros, fichasForros, activePayrollRange]);

  // Top KPI summary metrics
  const kpiSummary = useMemo(() => {
    const lowStockCount = insumosForros.filter(
      (i) =>
        typeof i.stockMinimo === 'number' &&
        i.stockMinimo > 0 &&
        (Number(i.stockDisponible) || 0) <= i.stockMinimo
    ).length;
    const avgUnitCost =
      fichasWithBreakdown.length > 0
        ? fichasWithBreakdown.reduce((sum, item) => sum + item.breakdown.costoTotalCalculadoUSD, 0) /
          fichasWithBreakdown.length
        : 0;
    const totalBatchUnits = ordenesFabricacionForros.reduce(
      (sum, o) => sum + (o.cantidadFabricada || 0),
      0
    );
    const totalBatchCostUSD = ordenesFabricacionForros.reduce(
      (sum, o) => sum + (o.costoTotalLoteUSD || 0),
      0
    );

    // Current week piecework total
    const weekBounds = getISOWeekBounds(0);
    const thisWeekDestajoUSD = ordenesFabricacionForros
      .filter((o) => {
        const d = (o.fecha || '').slice(0, 10);
        return d >= weekBounds.start && d <= weekBounds.end;
      })
      .reduce(
        (sum, o) =>
          sum + (Number(o.pagoCorteTotalUSD) || 0) + (Number(o.pagoCosturaTotalUSD) || 0),
        0
      );

    return {
      lowStockCount,
      avgUnitCost: Math.round(avgUnitCost * 100) / 100,
      totalBatchUnits,
      totalBatchCostUSD: Math.round(totalBatchCostUSD * 100) / 100,
      thisWeekDestajoUSD: Math.round(thisWeekDestajoUSD * 100) / 100,
    };
  }, [insumosForros, fichasWithBreakdown, ordenesFabricacionForros]);

  // Filtered lists
  const filteredInsumos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return insumosForros.filter((i) => {
      if (categoriaFilter !== 'all' && (i.categoria || 'otro') !== categoriaFilter) return false;
      if (!q) return true;
      return (
        i.nombre.toLowerCase().includes(q) ||
        UNIDAD_LABELS[i.unidad].toLowerCase().includes(q) ||
        CATEGORIA_LABELS[i.categoria || 'otro'].toLowerCase().includes(q) ||
        (i.proveedor || '').toLowerCase().includes(q)
      );
    });
  }, [insumosForros, searchTerm, categoriaFilter]);

  const filteredFichas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return fichasWithBreakdown;
    return fichasWithBreakdown.filter(
      ({ ficha }) =>
        ficha.modeloMoto.toLowerCase().includes(q) ||
        (ficha.notas || '').toLowerCase().includes(q)
    );
  }, [fichasWithBreakdown, searchTerm]);

  const filteredLotes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return ordenesFabricacionForros;
    return ordenesFabricacionForros.filter((o) => {
      const fichaName =
        o.modeloMotoSnapshot ||
        fichasForros.find((f) => f.id === o.fichaForroId)?.modeloMoto ||
        '';
      return (
        fichaName.toLowerCase().includes(q) ||
        o.cortadorNombre.toLowerCase().includes(q) ||
        o.costureroNombre.toLowerCase().includes(q) ||
        o.fecha.includes(q) ||
        o.id.toLowerCase().includes(q)
      );
    });
  }, [ordenesFabricacionForros, fichasForros, searchTerm]);

  // ==================== INSUMO HANDLERS ====================
  const computeSuggestedInsExpenseUSD = (
    stockStr: string,
    rendStr: string,
    costStr: string
  ): string => {
    const stockVal = Math.max(0, parseFloat(stockStr) || 0);
    const rendVal = Math.max(0.0001, parseFloat(rendStr) || 1);
    const costVal = Math.max(0, parseFloat(costStr) || 0);
    const total = Math.round((stockVal / rendVal) * costVal * 100) / 100;
    return total > 0 ? total.toFixed(2) : '';
  };

  const computeSuggestedRestockUSD = (
    ins: Insumo,
    unitsStr: string,
    mode: 'compra' | 'consumo'
  ): string => {
    const rawQty = Math.max(0, parseFloat(unitsStr) || 0);
    const purchaseUnits =
      mode === 'compra' ? rawQty : rawQty / Math.max(0.0001, ins.rendimientoPorUnidad || 1);
    const total = Math.round(purchaseUnits * (ins.costoUnitarioUSD || 0) * 100) / 100;
    return total > 0 ? total.toFixed(2) : '';
  };

  const openCreateInsumoModal = (defaultCat: InsumoCategoria = 'semicuero') => {
    const preset = CATEGORIA_DEFAULTS[defaultCat];
    setEditingInsumo(null);
    setInsCategoria(defaultCat);
    setInsNombre('');
    setInsUnidad(preset.unidad);
    setInsRendimiento(preset.rendimiento);
    setInsCosto('');
    setInsStock('0');
    setInsStockMin('');
    setInsProveedor('');
    setInsSaveSupplier(true);
    setInsRecordExpense(true);
    setInsExpenseDate(getLocalTodayISO());
    setInsTreasuryAccountId(getDefaultTreasuryAccountId(treasuryAccounts));
    setInsExpenseTotalUSD('');
    setInsExpenseTotalManual(false);
    setInsExpenseReference('');
    setInsImagenUrl('');
    setInsPhotoError(null);
    setShowInsPhotoLinkBox(false);
    setInsPhotoLinkInput('');
    setIsInsumoModalOpen(true);
  };

  const openEditInsumoModal = (ins: Insumo) => {
    setEditingInsumo(ins);
    setInsCategoria(ins.categoria || 'otro');
    setInsNombre(ins.nombre);
    setInsUnidad(ins.unidad);
    setInsRendimiento(String(ins.rendimientoPorUnidad));
    setInsCosto(String(ins.costoUnitarioUSD));
    setInsStock(String(ins.stockDisponible ?? 0));
    setInsStockMin(ins.stockMinimo !== undefined ? String(ins.stockMinimo) : '');
    setInsProveedor(ins.proveedor || '');
    setInsSaveSupplier(true);
    setInsRecordExpense(false);
    setInsExpenseDate(getLocalTodayISO());
    setInsTreasuryAccountId(getDefaultTreasuryAccountId(treasuryAccounts));
    setInsExpenseTotalUSD('');
    setInsExpenseTotalManual(false);
    setInsExpenseReference('');
    setInsImagenUrl(ins.imagenUrl || '');
    setInsPhotoError(null);
    setShowInsPhotoLinkBox(false);
    setInsPhotoLinkInput('');
    setIsInsumoModalOpen(true);
  };

  const handleUploadInsumoPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setInsPhotoError('Selecciona un archivo de imagen válido (JPG, PNG o WEBP).');
      return;
    }
    setInsPhotoError(null);
    setInsPhotoUploading(true);
    try {
      const prefix = insNombre.trim() || `insumo_${insCategoria}`;
      const uploadedUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
      setInsImagenUrl(uploadedUrl);
      setShowInsPhotoLinkBox(false);
      setInsPhotoLinkInput('');
    } catch (err: any) {
      console.warn('Error subiendo foto de insumo:', err);
      setInsPhotoError(
        err?.message ||
          'No se pudo subir la foto a Google Drive. Puedes conectar Drive o pegar un enlace de imagen.'
      );
    } finally {
      setInsPhotoUploading(false);
    }
  };

  const handleApplyInsumoPhotoLink = () => {
    const raw = extractFirstHttpUrl(insPhotoLinkInput);
    if (!raw || !/^https?:\/\//i.test(raw)) {
      setInsPhotoError('Pega un enlace de imagen válido que comience con https:// o http://');
      return;
    }
    if (isGoogleDriveFolderUrl(raw)) {
      setInsPhotoError(
        'Ese enlace es de una carpeta de Google Drive, no de una imagen. Copia el enlace del archivo.'
      );
      return;
    }
    setInsImagenUrl(normalizeImageUrl(raw));
    setInsPhotoError(null);
    setInsPhotoLinkInput('');
    setShowInsPhotoLinkBox(false);
  };

  const handleCategoriaChange = (nextCat: InsumoCategoria) => {
    setInsCategoria(nextCat);
    if (!editingInsumo) {
      const preset = CATEGORIA_DEFAULTS[nextCat];
      setInsUnidad(preset.unidad);
      setInsRendimiento(preset.rendimiento);
      if (!insExpenseTotalManual) {
        setInsExpenseTotalUSD(computeSuggestedInsExpenseUSD(insStock, preset.rendimiento, insCosto));
      }
    }
  };

  const handleUnidadChange = (nextUnidad: InsumoUnidad) => {
    setInsUnidad(nextUnidad);
    if (!editingInsumo) {
      const nextRend = nextUnidad === 'cono' ? '1500' : '1';
      setInsRendimiento(nextRend);
      if (!insExpenseTotalManual) {
        setInsExpenseTotalUSD(computeSuggestedInsExpenseUSD(insStock, nextRend, insCosto));
      }
    }
  };

  const handleSaveInsumo = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = insNombre.trim();
    const rendimiento = parseFloat(insRendimiento);
    const costo = parseFloat(insCosto);
    const stock = Math.max(0, parseFloat(insStock) || 0);
    const stockMin = insStockMin.trim() ? Math.max(0, parseFloat(insStockMin) || 0) : undefined;
    const cleanImg = insImagenUrl.trim();
    const rawProveedor = insProveedor.trim().replace(/\s+/g, ' ');

    if (!nombre) {
      showToast('Ingresa el nombre de la materia prima.', 'error');
      return;
    }
    if (!Number.isFinite(rendimiento) || rendimiento <= 0) {
      showToast('El rendimiento por unidad debe ser mayor a 0.', 'error');
      return;
    }
    if (!Number.isFinite(costo) || costo < 0) {
      showToast('Ingresa un costo unitario válido en USD.', 'error');
      return;
    }

    const parsedExpenseUSD = Math.round((parseFloat(insExpenseTotalUSD) || 0) * 100) / 100;
    if (!editingInsumo && insRecordExpense && (!Number.isFinite(parsedExpenseUSD) || parsedExpenseUSD <= 0)) {
      showToast(
        'Ingresa la existencia inicial comprada o un monto mayor a $0 para registrar el gasto en Tesorería (o desmarca la casilla de gasto).',
        'error'
      );
      return;
    }

    let finalProveedor = rawProveedor;
    let supplierSavedNow = false;
    if (rawProveedor && insSaveSupplier) {
      const supRes = addMaterialSupplier(rawProveedor);
      finalProveedor = supRes.supplier || rawProveedor;
      supplierSavedNow = supRes.added;
    }

    if (editingInsumo) {
      const res = updateInsumo(editingInsumo.id, {
        nombre,
        categoria: insCategoria,
        unidad: insUnidad,
        rendimientoPorUnidad: rendimiento,
        costoUnitarioUSD: costo,
        stockDisponible: stock,
        stockMinimo: stockMin,
        proveedor: finalProveedor || undefined,
        imagenUrl: cleanImg,
      });
      if (res) {
        const msg =
          res.recalculatedFichasCount > 0
            ? `Materia prima "${nombre}" actualizada · ${res.recalculatedFichasCount} ${
                res.recalculatedFichasCount === 1
                  ? 'modelo recalculado'
                  : 'modelos recalculados'
              } automáticamente.${supplierSavedNow ? ` · Proveedor "${finalProveedor}" guardado.` : ''}`
            : `Materia prima "${nombre}" actualizada.${supplierSavedNow ? ` · Proveedor "${finalProveedor}" guardado.` : ''}`;
        showToast(msg, 'success');
      }
    } else {
      const createdInsumo = addInsumo({
        nombre,
        categoria: insCategoria,
        unidad: insUnidad,
        rendimientoPorUnidad: rendimiento,
        costoUnitarioUSD: costo,
        stockDisponible: stock,
        stockMinimo: stockMin,
        proveedor: finalProveedor || undefined,
        imagenUrl: cleanImg || undefined,
      });

      let expenseSummary = '';
      if (insRecordExpense && parsedExpenseUSD > 0) {
        const availableAccounts =
          treasuryAccounts.length > 0 ? treasuryAccounts : initializeDefaultTreasuryAccounts();
        const selectedAcc =
          availableAccounts.find((a) => a.id === insTreasuryAccountId) ||
          availableAccounts.find((a) => a.id === getDefaultTreasuryAccountId(availableAccounts)) ||
          availableAccounts[0];
        const { paymentCurrencyType, paymentMethod } =
          mapTreasuryAccountToExpensePayment(selectedAcc);
        const activeRate = bcvRate > 0 ? bcvRate : 1;
        const unitLabel = getInsumoConsumoUnitLabel(createdInsumo);
        const qtyDesc = stock > 0 ? ` (${formatQty(stock)} ${unitLabel})` : '';
        const newExpense = addExpense({
          date: insExpenseDate || getLocalTodayISO(),
          category: 'Compra Materia Prima (Tapicería)',
          description: `Compra materia prima: ${nombre}${qtyDesc}`,
          beneficiary: finalProveedor || undefined,
          amountUSD: parsedExpenseUSD,
          amountBs: Math.round(parsedExpenseUSD * activeRate * 100) / 100,
          bcvRate: activeRate,
          paymentCurrencyType,
          paymentMethod,
          reference: insExpenseReference.trim() || undefined,
          notes: `Ingreso inicial desde Tapicería de Asientos${
            finalProveedor ? ` · Proveedor: ${finalProveedor}` : ''
          }`,
          treasuryAccountId: selectedAcc?.id,
          deductFromTreasury: true,
        });
        expenseSummary = ` · Gasto ${newExpense.expenseNumber} (${formatUSD(
          newExpense.amountUSD
        )}) descontado de ${selectedAcc?.name || 'Tesorería'}`;
      }

      showToast(
        `"${nombre}" agregado al catálogo${expenseSummary}${
          supplierSavedNow ? ` · Proveedor "${finalProveedor}" guardado` : ''
        }.`,
        'success'
      );
    }

    setIsInsumoModalOpen(false);
  };

  const startQuickPriceEdit = (ins: Insumo) => {
    setQuickEditInsumoId(ins.id);
    setQuickEditPrice(String(ins.costoUnitarioUSD));
  };

  const saveQuickPriceEdit = (ins: Insumo) => {
    const parsed = parseFloat(quickEditPrice);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast('Ingresa un costo válido en USD.', 'error');
      return;
    }
    const res = updateInsumo(ins.id, { costoUnitarioUSD: parsed });
    setQuickEditInsumoId(null);
    if (res) {
      const msg =
        res.recalculatedFichasCount > 0
          ? `Nuevo costo ${formatUSD(parsed)} para "${ins.nombre}" · ${
              res.recalculatedFichasCount
            } ${
              res.recalculatedFichasCount === 1
                ? 'ficha técnica recalculada'
                : 'fichas técnicas recalculadas'
            } al instante.`
          : `Costo de "${ins.nombre}" actualizado a ${formatUSD(parsed)}.`;
      showToast(msg, 'success');
    }
  };

  const openRestockModal = (ins: Insumo) => {
    const initialUnits = ins.unidad === 'metro' ? '25' : ins.unidad === 'cono' ? '1' : '50';
    setRestockTarget(ins);
    setRestockUnits(initialUnits);
    setRestockMode('compra');
    setRestockProveedor(ins.proveedor || '');
    setRestockSaveSupplier(true);
    setRestockRecordExpense(true);
    setRestockDate(getLocalTodayISO());
    setRestockTreasuryAccountId(getDefaultTreasuryAccountId(treasuryAccounts));
    setRestockTotalUSD(computeSuggestedRestockUSD(ins, initialUnits, 'compra'));
    setRestockTotalManual(false);
    setRestockUpdateUnitCost(false);
    setRestockReference('');
  };

  const handleConfirmRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const rawQty = parseFloat(restockUnits);
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      showToast('Ingresa una cantidad mayor a 0.', 'error');
      return;
    }
    const parsedTotalUSD = Math.round((parseFloat(restockTotalUSD) || 0) * 100) / 100;
    if (restockRecordExpense && (!Number.isFinite(parsedTotalUSD) || parsedTotalUSD <= 0)) {
      showToast(
        'Ingresa el monto total de la compra en USD mayor a $0 para registrarlo en Gastos y Tesorería (o desmarca la casilla de gasto).',
        'error'
      );
      return;
    }

    const rawProveedor = restockProveedor.trim().replace(/\s+/g, ' ');
    let finalProveedor = rawProveedor;
    let supplierSavedNow = false;
    if (rawProveedor && restockSaveSupplier) {
      const supRes = addMaterialSupplier(rawProveedor);
      finalProveedor = supRes.supplier || rawProveedor;
      supplierSavedNow = supRes.added;
    }

    const deltaConsumo =
      restockMode === 'compra' ? rawQty * restockTarget.rendimientoPorUnidad : rawQty;
    const purchaseUnits =
      restockMode === 'compra'
        ? rawQty
        : rawQty / Math.max(0.0001, restockTarget.rendimientoPorUnidad || 1);
    const impliedUnitCost =
      purchaseUnits > 0 ? Math.round((parsedTotalUSD / purchaseUnits) * 10000) / 10000 : restockTarget.costoUnitarioUSD;

    const updated = adjustInsumoStock(restockTarget.id, deltaConsumo);
    if (
      updated &&
      ((finalProveedor && finalProveedor !== (restockTarget.proveedor || '')) ||
        (restockUpdateUnitCost && parsedTotalUSD > 0 && purchaseUnits > 0))
    ) {
      updateInsumo(restockTarget.id, {
        ...(finalProveedor ? { proveedor: finalProveedor } : {}),
        ...(restockUpdateUnitCost && parsedTotalUSD > 0 && purchaseUnits > 0
          ? { costoUnitarioUSD: impliedUnitCost }
          : {}),
      });
    }

    let expenseSummary = '';
    if (restockRecordExpense && parsedTotalUSD > 0) {
      const availableAccounts =
        treasuryAccounts.length > 0 ? treasuryAccounts : initializeDefaultTreasuryAccounts();
      const selectedAcc =
        availableAccounts.find((a) => a.id === restockTreasuryAccountId) ||
        availableAccounts.find((a) => a.id === getDefaultTreasuryAccountId(availableAccounts)) ||
        availableAccounts[0];
      const { paymentCurrencyType, paymentMethod } =
        mapTreasuryAccountToExpensePayment(selectedAcc);
      const activeRate = bcvRate > 0 ? bcvRate : 1;
      const unitLbl = getInsumoConsumoUnitLabel(restockTarget);
      const buyLabel =
        restockMode === 'compra'
          ? `${formatQty(rawQty)} ${UNIDAD_LABELS[restockTarget.unidad].toLowerCase()}${
              rawQty === 1 ? '' : 's'
            }`
          : `${formatQty(deltaConsumo)} ${unitLbl}`;

      const newExpense = addExpense({
        date: restockDate || getLocalTodayISO(),
        category: 'Compra Materia Prima (Tapicería)',
        description: `Compra materia prima: ${restockTarget.nombre} (${buyLabel})`,
        beneficiary: finalProveedor || undefined,
        amountUSD: parsedTotalUSD,
        amountBs: Math.round(parsedTotalUSD * activeRate * 100) / 100,
        bcvRate: activeRate,
        paymentCurrencyType,
        paymentMethod,
        reference: restockReference.trim() || undefined,
        notes: `Reposición de materia prima (+${formatQty(deltaConsumo)} ${unitLbl})${
          finalProveedor ? ` · Proveedor: ${finalProveedor}` : ''
        }`,
        treasuryAccountId: selectedAcc?.id,
        deductFromTreasury: true,
      });
      expenseSummary = ` · Gasto ${newExpense.expenseNumber} (${formatUSD(
        newExpense.amountUSD
      )}) descontado de ${selectedAcc?.name || 'Tesorería'}`;
    }

    if (updated) {
      const unitLbl = getInsumoConsumoUnitLabel(restockTarget);
      showToast(
        `Stock de "${restockTarget.nombre}" repuesto (+${formatQty(
          deltaConsumo
        )} ${unitLbl}) · Disponible: ${formatQty(updated.stockDisponible || 0)} ${unitLbl}${expenseSummary}${
          supplierSavedNow ? ` · Proveedor "${finalProveedor}" guardado` : ''
        }.`,
        'success'
      );
    }
    setRestockTarget(null);
  };

  const handleLoadStarterInsumos = () => {
    const starter: Array<Omit<Insumo, 'id' | 'createdAt' | 'updatedAt'>> = [
      {
        nombre: 'Semicuero Negro Antideslizante',
        categoria: 'semicuero',
        unidad: 'metro',
        rendimientoPorUnidad: 1,
        costoUnitarioUSD: 6.5,
        stockDisponible: 30,
        stockMinimo: 5,
      },
      {
        nombre: 'Hilo Nylon #40 (Cono 1500m)',
        categoria: 'hilo',
        unidad: 'cono',
        rendimientoPorUnidad: 1500,
        costoUnitarioUSD: 4.5,
        stockDisponible: 3000,
        stockMinimo: 500,
      },
      {
        nombre: 'Vivo / Ribete Plástico',
        categoria: 'vivo',
        unidad: 'metro',
        rendimientoPorUnidad: 1,
        costoUnitarioUSD: 0.35,
        stockDisponible: 50,
        stockMinimo: 10,
      },
      {
        nombre: 'Elástico Reforzado 2cm',
        categoria: 'elastico',
        unidad: 'metro',
        rendimientoPorUnidad: 1,
        costoUnitarioUSD: 0.4,
        stockDisponible: 40,
        stockMinimo: 8,
      },
      {
        nombre: 'Bolsa Empaque + Etiqueta',
        categoria: 'empaque',
        unidad: 'unidad',
        rendimientoPorUnidad: 1,
        costoUnitarioUSD: 0.25,
        stockDisponible: 200,
        stockMinimo: 25,
      },
    ];
    starter.forEach((item) => addInsumo(item));
    showToast(
      'Se cargaron 5 materias primas base (semicuero, hilo, vivo, elástico y empaque). Edita sus precios o stock cuando desees.',
      'info'
    );
  };

  // ==================== FICHA FORRO HANDLERS ====================
  const openCreateFichaModal = () => {
    setEditingFicha(null);
    setFichaModelo('');

    // Pre-populate with first semicuero + first hilo if present in catalog for super fast entry
    const defaultRows: Array<{ insumoId: string; cantidadNeta: string; porcentajeMerma: string }> =
      [];
    const firstSemicuero = insumosForros.find(
      (i) => i.categoria === 'semicuero' || i.unidad === 'metro'
    );
    const firstHilo = insumosForros.find(
      (i) => i.categoria === 'hilo' || i.unidad === 'cono'
    );
    if (firstSemicuero) {
      defaultRows.push({
        insumoId: firstSemicuero.id,
        cantidadNeta: '0.35',
        porcentajeMerma: '10',
      });
    }
    if (firstHilo && firstHilo.id !== firstSemicuero?.id) {
      defaultRows.push({
        insumoId: firstHilo.id,
        cantidadNeta: '18',
        porcentajeMerma: '5',
      });
    }
    if (defaultRows.length === 0 && insumosForros.length > 0) {
      defaultRows.push({
        insumoId: insumosForros[0].id,
        cantidadNeta: '1',
        porcentajeMerma: '5',
      });
    }

    setFichaMateriales(defaultRows);
    setFichaPagoCorte('0.50');
    setFichaPagoCostura('1.00');
    setFichaCostoIndirecto('0.25');
    setFichaMargenPct('45');
    setFichaPrecioManual('');
    setFichaAutoPriceFromMargin(true);
    setFichaProductoId('');
    setFichaNotas('');
    setIsFichaModalOpen(true);
  };

  const openEditFichaModal = (ficha: FichaForro) => {
    setEditingFicha(ficha);
    setFichaModelo(ficha.modeloMoto);
    setFichaMateriales(
      ficha.materiales.map((m) => ({
        insumoId: m.insumoId,
        cantidadNeta: String(m.cantidadNeta),
        porcentajeMerma: String(m.porcentajeMerma),
      }))
    );
    setFichaPagoCorte(String(ficha.pagoCorteUSD));
    setFichaPagoCostura(String(ficha.pagoCosturaUSD));
    setFichaCostoIndirecto(String(ficha.costoIndirectoUSD));
    if (typeof ficha.margenGananciaPct === 'number' && ficha.margenGananciaPct > 0) {
      setFichaMargenPct(String(ficha.margenGananciaPct));
      setFichaAutoPriceFromMargin(true);
      setFichaPrecioManual(
        ficha.precioVentaSugeridoUSD ? String(ficha.precioVentaSugeridoUSD) : ''
      );
    } else {
      setFichaMargenPct('45');
      setFichaAutoPriceFromMargin(!ficha.precioVentaSugeridoUSD);
      setFichaPrecioManual(
        ficha.precioVentaSugeridoUSD ? String(ficha.precioVentaSugeridoUSD) : ''
      );
    }
    setFichaProductoId(ficha.productoInventarioId || '');
    setFichaNotas(ficha.notas || '');
    setIsFichaModalOpen(true);
  };

  const addFichaMaterialRow = (preferredCategory?: InsumoCategoria) => {
    if (insumosForros.length === 0) return;
    const usedIds = new Set(fichaMateriales.map((m) => m.insumoId));
    let candidate: Insumo | undefined;
    if (preferredCategory) {
      candidate =
        insumosForros.find(
          (i) => (i.categoria || 'otro') === preferredCategory && !usedIds.has(i.id)
        ) || insumosForros.find((i) => (i.categoria || 'otro') === preferredCategory);
    }
    if (!candidate) {
      candidate = insumosForros.find((i) => !usedIds.has(i.id)) || insumosForros[0];
    }
    const preset = CATEGORIA_DEFAULTS[candidate.categoria || 'otro'];
    setFichaMateriales((prev) => [
      ...prev,
      {
        insumoId: candidate!.id,
        cantidadNeta:
          candidate!.unidad === 'cono'
            ? '18'
            : candidate!.unidad === 'metro'
            ? preset.defaultNeta
            : '1',
        porcentajeMerma: candidate!.unidad === 'unidad' ? '0' : preset.defaultMerma,
      },
    ]);
  };

  const updateFichaMaterialRow = (
    index: number,
    field: 'insumoId' | 'cantidadNeta' | 'porcentajeMerma',
    value: string
  ) => {
    setFichaMateriales((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const removeFichaMaterialRow = (index: number) => {
    setFichaMateriales((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Live preview breakdown + suggested price inside Ficha modal
  const fichaModalPreview = useMemo(() => {
    const parsedMaterials: FichaForroMaterial[] = fichaMateriales
      .filter((m) => Boolean(m.insumoId))
      .map((m) => ({
        insumoId: m.insumoId,
        cantidadNeta: Math.max(0, parseFloat(m.cantidadNeta) || 0),
        porcentajeMerma: Math.max(0, parseFloat(m.porcentajeMerma) || 0),
      }));

    const breakdown = calculateFichaForroBreakdown(
      {
        materiales: parsedMaterials,
        pagoCorteUSD: Math.max(0, parseFloat(fichaPagoCorte) || 0),
        pagoCosturaUSD: Math.max(0, parseFloat(fichaPagoCostura) || 0),
        costoIndirectoUSD: Math.max(0, parseFloat(fichaCostoIndirecto) || 0),
      },
      insumosForros
    );

    const parsedMargin = Math.min(95, Math.max(0, parseFloat(fichaMargenPct) || 0));
    const suggestedFromMargin = calculateSuggestedSalePriceFromMargin(
      breakdown.costoTotalCalculadoUSD,
      parsedMargin
    );
    const activeSalePrice = fichaAutoPriceFromMargin
      ? suggestedFromMargin
      : Math.max(0, parseFloat(fichaPrecioManual) || 0);
    const netProfitUSD =
      Math.round((activeSalePrice - breakdown.costoTotalCalculadoUSD) * 100) / 100;
    const effectiveMarginPct =
      activeSalePrice > 0
        ? Math.round((netProfitUSD / activeSalePrice) * 1000) / 10
        : 0;

    return {
      breakdown,
      parsedMargin,
      suggestedFromMargin,
      activeSalePrice,
      netProfitUSD,
      effectiveMarginPct,
    };
  }, [
    fichaMateriales,
    fichaPagoCorte,
    fichaPagoCostura,
    fichaCostoIndirecto,
    fichaMargenPct,
    fichaPrecioManual,
    fichaAutoPriceFromMargin,
    insumosForros,
  ]);

  const handleSaveFicha = (e: React.FormEvent) => {
    e.preventDefault();
    const modelo = fichaModelo.trim();
    if (!modelo) {
      showToast('Ingresa el nombre del modelo de moto o forro.', 'error');
      return;
    }

    const parsedMaterials: FichaForroMaterial[] = fichaMateriales
      .filter((m) => Boolean(m.insumoId) && (parseFloat(m.cantidadNeta) || 0) > 0)
      .map((m) => ({
        insumoId: m.insumoId,
        cantidadNeta: Math.max(0, parseFloat(m.cantidadNeta) || 0),
        porcentajeMerma: Math.max(0, parseFloat(m.porcentajeMerma) || 0),
      }));

    const parsedMargin = Math.min(95, Math.max(0, parseFloat(fichaMargenPct) || 0));
    const payload = {
      modeloMoto: modelo,
      materiales: parsedMaterials,
      pagoCorteUSD: Math.max(0, parseFloat(fichaPagoCorte) || 0),
      pagoCosturaUSD: Math.max(0, parseFloat(fichaPagoCostura) || 0),
      costoIndirectoUSD: Math.max(0, parseFloat(fichaCostoIndirecto) || 0),
      margenGananciaPct: fichaAutoPriceFromMargin && parsedMargin > 0 ? parsedMargin : undefined,
      precioVentaSugeridoUSD:
        fichaModalPreview.activeSalePrice > 0 ? fichaModalPreview.activeSalePrice : undefined,
      productoInventarioId: fichaProductoId || undefined,
      notas: fichaNotas.trim() || undefined,
    };

    if (editingFicha) {
      updateFichaForro(editingFicha.id, payload);
      showToast(`Ficha técnica "${modelo}" actualizada.`, 'success');
    } else {
      addFichaForro(payload);
      showToast(`Ficha técnica "${modelo}" guardada.`, 'success');
    }

    setIsFichaModalOpen(false);
  };

  const handleSyncFichaToInventory = (ficha: FichaForro) => {
    const synced = syncFichaToProductInventory(ficha.id, true);
    if (synced) {
      showToast(
        `Producto "${synced.name}" sincronizado en Inventario (Costo: ${formatUSD(
          synced.costPrice
        )} · PVP: ${formatUSD(synced.salePrice)}).`,
        'success'
      );
    }
  };

  // ==================== ORDEN DE FABRICACIÓN (LOTE) HANDLERS ====================
  const openCreateLoteModal = (preselectedFichaId?: string) => {
    const targetFichaId = preselectedFichaId || fichasForros[0]?.id || '';
    const targetFicha = fichasForros.find((f) => f.id === targetFichaId);
    setLoteFecha(getLocalTodayISO());
    setLoteFichaId(targetFichaId);
    setLoteCantidad('10');
    setLoteCortadorId('');
    setLoteCortadorNombre('');
    setLoteCostureroId('');
    setLoteCostureroNombre('');
    setLoteDescontarMP(true);
    setLoteSumarProductos(true);
    setLoteProductoId(targetFicha?.productoInventarioId || '__AUTO_CREATE__');
    setLoteSyncCommissions(true);
    setLoteNotas('');
    if (preselectedFichaId) {
      setSubTab('lotes');
    }
    setIsLoteModalOpen(true);
  };

  const handleLoteFichaChange = (nextId: string) => {
    setLoteFichaId(nextId);
    const f = fichasForros.find((x) => x.id === nextId);
    setLoteProductoId(f?.productoInventarioId || '__AUTO_CREATE__');
  };

  const selectedLoteFicha = useMemo(
    () => fichasForros.find((f) => f.id === loteFichaId) || null,
    [fichasForros, loteFichaId]
  );

  const selectedLotePreview = useMemo(() => {
    if (!selectedLoteFicha) return null;
    const qty = Math.max(1, Math.round(parseInt(loteCantidad, 10) || 0));
    const breakdown = calculateFichaForroBreakdown(selectedLoteFicha, insumosForros);
    const totalMaterialesUSD = Math.round(breakdown.costoMaterialesUSD * qty * 100) / 100;
    const totalCorteUSD = Math.round(breakdown.pagoCorteUSD * qty * 100) / 100;
    const totalCosturaUSD = Math.round(breakdown.pagoCosturaUSD * qty * 100) / 100;
    const totalIndirectoUSD = Math.round(breakdown.costoIndirectoUSD * qty * 100) / 100;
    const costoTotalLoteUSD = Math.round(breakdown.costoTotalCalculadoUSD * qty * 100) / 100;

    const materialesLote = breakdown.lines.map((line) => {
      const ins = insumoById.get(line.insumoId);
      const stockActual = Number(ins?.stockDisponible) || 0;
      const cantidadBrutaTotal = Math.round(line.cantidadBruta * qty * 1000) / 1000;
      const stockRestante = Math.round((stockActual - cantidadBrutaTotal) * 1000) / 1000;
      return {
        ...line,
        cantidadBrutaTotal,
        costoTotalUSD: Math.round(line.costoLineaUSD * qty * 100) / 100,
        stockActual,
        stockRestante,
        insuficiente: stockActual < cantidadBrutaTotal,
      };
    });

    const hasInsufficientStock = materialesLote.some((m) => m.insuficiente);

    return {
      qty,
      breakdown,
      totalMaterialesUSD,
      totalCorteUSD,
      totalCosturaUSD,
      totalIndirectoUSD,
      costoTotalLoteUSD,
      materialesLote,
      hasInsufficientStock,
    };
  }, [selectedLoteFicha, loteCantidad, insumosForros, insumoById]);

  const handleSelectCortador = (techId: string) => {
    setLoteCortadorId(techId);
    const tech = activeTechnicians.find((t) => t.id === techId);
    if (tech) setLoteCortadorNombre(tech.name);
  };

  const handleSelectCosturero = (techId: string) => {
    setLoteCostureroId(techId);
    const tech = activeTechnicians.find((t) => t.id === techId);
    if (tech) setLoteCostureroNombre(tech.name);
  };

  const handleSaveLote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loteFichaId || !selectedLoteFicha) {
      showToast('Selecciona una ficha técnica para fabricar el lote.', 'error');
      return;
    }
    const qty = Math.max(1, Math.round(parseInt(loteCantidad, 10) || 0));
    if (qty < 1) {
      showToast('La cantidad fabricada debe ser al menos 1.', 'error');
      return;
    }
    if (!loteCortadorNombre.trim() || !loteCostureroNombre.trim()) {
      showToast('Indica el nombre del cortador y del costurero.', 'error');
      return;
    }

    const isAutoCreateProd = loteProductoId === '__AUTO_CREATE__';
    const created = addOrdenFabricacion({
      fecha: loteFecha || getLocalTodayISO(),
      fichaForroId: loteFichaId,
      cantidadFabricada: qty,
      cortadorId: loteCortadorId || undefined,
      cortadorNombre: loteCortadorNombre.trim(),
      costureroId: loteCostureroId || undefined,
      costureroNombre: loteCostureroNombre.trim(),
      descontarMateriaPrima: loteDescontarMP,
      sumarInventarioProductos: loteSumarProductos,
      productoInventarioId: isAutoCreateProd ? undefined : loteProductoId || undefined,
      crearProductoSiNoExiste: loteSumarProductos && isAutoCreateProd,
      syncCommissions: loteSyncCommissions,
      notas: loteNotas.trim() || undefined,
    });

    if (created) {
      const actionsSummary: string[] = [];
      if (created.materiaPrimaDescontada) actionsSummary.push('materia prima descontada');
      if (created.inventarioProductosSumado) {
        actionsSummary.push(`+${qty} und sumadas a Inventario`);
      }
      if (created.syncCommissions) actionsSummary.push('comisiones sincronizadas');
      showToast(
        `Lote registrado (${qty} × ${selectedLoteFicha.modeloMoto} · ${formatUSD(
          created.costoTotalLoteUSD
        )})${actionsSummary.length > 0 ? ` — ${actionsSummary.join(', ')}.` : '.'}`,
        'success'
      );
      setIsLoteModalOpen(false);
    }
  };

  const handleCopyWeeklyPayroll = () => {
    if (weeklyPayrollSummary.rows.length === 0) return;
    const lines: string[] = [
      `RESUMEN DE PAGO POR DESTAJO (FORROS DE ASIENTO)`,
      `Período: ${activePayrollRange.start} al ${activePayrollRange.end}`,
      `Lotes: ${weeklyPayrollSummary.lotesInRangeCount} (${weeklyPayrollSummary.totalPiezasLotes} forros)`,
      `----------------------------------------`,
      ...weeklyPayrollSummary.rows.map(
        (r) =>
          `• ${r.nombre}: Corte ${r.piezasCortadas} pzas (${formatUSD(
            r.pagoCorteUSD
          )}) | Costura ${r.piezasCosidas} pzas (${formatUSD(
            r.pagoCosturaUSD
          )}) => TOTAL: ${formatUSD(r.totalPagarUSD)}${
            bcvRate > 0 ? ` (${formatBs(r.totalPagarUSD, bcvRate)})` : ''
          }`
      ),
      `----------------------------------------`,
      `TOTAL GENERAL DESTAJO: ${formatUSD(weeklyPayrollSummary.totalGeneralUSD)}${
        bcvRate > 0 ? ` (${formatBs(weeklyPayrollSummary.totalGeneralUSD, bcvRate)})` : ''
      }`,
    ];
    navigator.clipboard
      ?.writeText(lines.join('\n'))
      .then(() => showToast('Resumen semanal copiado al portapapeles.', 'info'))
      .catch(() => showToast('No se pudo copiar automáticamente.', 'error'));
  };

  // ==================== DELETE CONFIRMATION HANDLER ====================
  const handleConfirmDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.kind === 'insumo') {
      deleteInsumo(deleteConfirm.id);
      showToast(`Insumo "${deleteConfirm.label}" eliminado.`, 'info');
    } else if (deleteConfirm.kind === 'ficha') {
      deleteFichaForro(deleteConfirm.id);
      showToast(`Ficha técnica "${deleteConfirm.label}" eliminada.`, 'info');
    } else if (deleteConfirm.kind === 'lote') {
      deleteOrdenFabricacion(deleteConfirm.id);
      showToast(`Lote eliminado y movimientos de inventario revertidos.`, 'info');
    }
    setDeleteConfirm(null);
  };

  const insumoModalConsumptionCost = useMemo(() => {
    const rend = Math.max(0.0001, parseFloat(insRendimiento) || 1);
    const cost = Math.max(0, parseFloat(insCosto) || 0);
    return cost / rend;
  }, [insRendimiento, insCosto]);

  return (
    <div className="space-y-5">
      {/* Transient Toast Banner */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : toast.type === 'info'
              ? 'bg-slate-50 border-slate-200 text-slate-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  toast.type === 'info' ? 'text-slate-600' : 'text-emerald-600'
                }`}
              />
            )}
            <span className="truncate">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0"
            aria-label="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Materia Prima Registrada</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {insumosForros.length}
            </span>
            <span className="text-xs text-slate-500">insumos</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {kpiSummary.lowStockCount > 0 ? (
              <span className="text-amber-700 font-semibold">
                {kpiSummary.lowStockCount} con stock bajo
              </span>
            ) : (
              'Precios desacoplados · recálculo automático'
            )}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Fichas / Modelos de Forro</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {fichasForros.length}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              · Prom. {formatUSD(kpiSummary.avgUnitCost)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {bcvRate > 0 ? formatBs(kpiSummary.avgUnitCost, bcvRate) : 'Costo unitario promedio'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Forros Producidos en Lote</span>
            <Factory className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {kpiSummary.totalBatchUnits}
            </span>
            <span className="text-xs text-slate-500">unidades</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {ordenesFabricacionForros.length} lotes · {formatUSD(kpiSummary.totalBatchCostUSD)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Destajo Esta Semana</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatUSD(kpiSummary.thisWeekDestajoUSD)}
          </div>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {bcvRate > 0
              ? formatBs(kpiSummary.thisWeekDestajoUSD, bcvRate)
              : 'Corte + costura semanal'}
          </p>
        </div>
      </div>

      {/* Main Connected 3-View Workspace */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Sub-navigation & Toolbar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => {
                setSubTab('insumos');
                setSearchTerm('');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'insumos'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              1. Catálogo de Materia Prima ({insumosForros.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('fichas');
                setSearchTerm('');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'fichas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              2. Fichas Técnicas ({fichasForros.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('lotes');
                setSearchTerm('');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subTab === 'lotes'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Factory className="w-3.5 h-3.5" />
              3. Órdenes de Producción y Destajo ({ordenesFabricacionForros.length})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  subTab === 'insumos'
                    ? 'Buscar semicuero, hilo, vivo...'
                    : subTab === 'fichas'
                    ? 'Buscar modelo (Bera SBR, TX 200)...'
                    : 'Buscar lote, modelo o personal...'
                }
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowOverviewGuide((v) => !v)}
              aria-expanded={showOverviewGuide}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showOverviewGuide
                  ? 'bg-sky-50 border-sky-300 text-sky-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
              title="Ver u ocultar guía de términos y pasos"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {showOverviewGuide ? 'Ocultar guía' : '¿Cómo funciona?'}
            </button>

            {subTab === 'insumos' && (
              <button
                type="button"
                onClick={() => {
                  resetModalHelp(INSUMO_HELP_KEYS);
                  openCreateInsumoModal('semicuero');
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Nueva Materia Prima
              </button>
            )}

            {subTab === 'fichas' && (
              <button
                type="button"
                onClick={() => {
                  resetModalHelp(FICHA_HELP_KEYS);
                  openCreateFichaModal();
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Nueva Ficha Técnica
              </button>
            )}

            {subTab === 'lotes' && (
              <button
                type="button"
                onClick={() => {
                  resetModalHelp(LOTE_HELP_KEYS);
                  openCreateLoteModal();
                }}
                disabled={fichasForros.length === 0}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Registrar Lote
              </button>
            )}
          </div>
        </div>

        {/* Click-to-toggle Quick Plain-Spanish Guide */}
        {showOverviewGuide && (
          <div className="px-4 sm:px-5 py-3.5 bg-sky-50/70 border-b border-sky-200 text-xs text-slate-700 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900">
                  Guía rápida paso a paso (haz clic en el ícono ? de cualquier casilla para ver su
                  explicación)
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Sigue estos 3 pasos en orden para calcular costos reales, precios de venta y pagos
                  semanales sin complicarte con términos técnicos:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOverviewGuide(false)}
                className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-sky-100 shrink-0"
                aria-label="Cerrar guía rápida"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-white border border-sky-200/80 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-slate-900">1. Catálogo de Materia Prima</div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Anota cuánto te cuestan tus telas (semicuero), conos de hilo, vivos, elásticos y
                  bolsas. Si sube el precio del semicuero, solo lo cambias aquí y todos los modelos
                  se actualizan solos.
                </p>
              </div>
              <div className="bg-white border border-sky-200/80 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-slate-900">2. Fichas Técnicas (Recetas)</div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Define cuánto gasta <strong>1 forro</strong> de cada modelo de moto (tela +
                  merma/desperdicio + hilo + pago de corte + costura + gastos del taller) y obtén el
                  precio sugerido según la ganancia que deseas.
                </p>
              </div>
              <div className="bg-white border border-sky-200/80 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-slate-900">
                  3. Órdenes de Producción y Destajo
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  Registra cada tanda fabricada (modelo, cantidad, quién cortó y quién cosió). El
                  sistema resta el material gastado, suma los forros listos a tu tienda y calcula el
                  pago semanal por pieza (destajo).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ==================== VISTA 1: CATÁLOGO DE MATERIA PRIMA ==================== */}
        {subTab === 'insumos' && (
          <div className="p-4 sm:p-5 space-y-4">
            {insumosForros.length === 0 ? (
              <div className="py-12 px-4 text-center max-w-lg mx-auto">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Package className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Sin materias primas registradas
                </h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Registra tus rollos de semicuero (costo por metro), conos de hilo (costo por cono
                  y metros por cono), vivos, elásticos y empaques. Al cambiar un precio aquí, todos
                  los modelos que usan ese material se recalculan automáticamente.
                </p>
                <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openCreateInsumoModal('semicuero')}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Registrar primera materia prima
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadStarterInsumos}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Cargar 5 insumos base
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Category Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto max-w-full">
                    {(
                      [
                        ['all', 'Todos'],
                        ['semicuero', 'Semicuero'],
                        ['hilo', 'Hilo'],
                        ['vivo', 'Vivos'],
                        ['elastico', 'Elásticos'],
                        ['empaque', 'Empaques'],
                      ] as Array<['all' | InsumoCategoria, string]>
                    ).map(([catKey, label]) => (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => setCategoriaFilter(catKey)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          categoriaFilter === catKey
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-slate-500">
                    Haz clic en el costo USD para editar al vuelo y recalcular modelos.
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-2.5 px-3.5">Materia Prima</th>
                        <th className="py-2.5 px-3.5">Compra / Rendimiento</th>
                        <th className="py-2.5 px-3.5 text-right">Existencia (Stock)</th>
                        <th className="py-2.5 px-3.5 text-right">Costo Unitario (USD)</th>
                        <th className="py-2.5 px-3.5 text-right">Costo x Consumo</th>
                        <th className="py-2.5 px-3.5 text-center">En Modelos</th>
                        <th className="py-2.5 px-3.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredInsumos.map((ins) => {
                        const consumoUnit = getInsumoConsumoUnitLabel(ins);
                        const costoConsumo = getInsumoCostoPorConsumoUSD(ins);
                        const usageCount = insumoUsageCount.get(ins.id) || 0;
                        const isQuickEditing = quickEditInsumoId === ins.id;
                        const stockVal = Number(ins.stockDisponible) || 0;
                        const isLowStock =
                          typeof ins.stockMinimo === 'number' &&
                          ins.stockMinimo > 0 &&
                          stockVal <= ins.stockMinimo;
                        const equivPurchaseUnits =
                          ins.rendimientoPorUnidad > 1
                            ? Math.round((stockVal / ins.rendimientoPorUnidad) * 100) / 100
                            : null;

                        return (
                          <tr key={ins.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-3.5">
                              <div className="flex items-center gap-3">
                                {ins.imagenUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPhoto({
                                        url: ins.imagenUrl!,
                                        title: ins.nombre,
                                        subtitle: `${CATEGORIA_LABELS[ins.categoria || 'otro']} · ${formatUSD(
                                          ins.costoUnitarioUSD
                                        )} / ${UNIDAD_LABELS[ins.unidad]}`,
                                      })
                                    }
                                    className="group relative w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0 focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    title="Ver foto ampliada"
                                  >
                                    <ResilientInsumoPhoto
                                      url={ins.imagenUrl}
                                      alt={ins.nombre}
                                      className="w-full h-full object-cover"
                                      fallbackSize={400}
                                    />
                                    <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                                      <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openEditInsumoModal(ins)}
                                    className="w-10 h-10 rounded-lg border border-dashed border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-slate-400 hover:text-slate-600 flex items-center justify-center shrink-0 transition-colors"
                                    title="Agregar foto a este insumo"
                                  >
                                    <Camera className="w-4 h-4" />
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 truncate">
                                    {ins.nombre}
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    {CATEGORIA_LABELS[ins.categoria || 'otro']}
                                    {ins.proveedor ? ` · ${ins.proveedor}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-xs text-slate-600">
                              <div className="font-medium text-slate-800">
                                {UNIDAD_LABELS[ins.unidad]}
                              </div>
                              <div className="font-mono tabular-nums text-slate-500">
                                Rinde {ins.rendimientoPorUnidad.toLocaleString('es-VE')}{' '}
                                {consumoUnit}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-right">
                              <div
                                className={`font-mono tabular-nums text-sm font-semibold ${
                                  isLowStock ? 'text-amber-700' : 'text-slate-900'
                                }`}
                              >
                                {formatQty(stockVal)} {consumoUnit}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {equivPurchaseUnits !== null
                                  ? `≈ ${equivPurchaseUnits} ${ins.unidad}s`
                                  : isLowStock
                                  ? `Mín: ${ins.stockMinimo} ${consumoUnit} · Stock bajo`
                                  : ins.stockMinimo
                                  ? `Mín: ${ins.stockMinimo} ${consumoUnit}`
                                  : 'Disponible'}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-right">
                              {isQuickEditing ? (
                                <div className="inline-flex items-center justify-end gap-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    autoFocus
                                    value={quickEditPrice}
                                    onChange={(e) => setQuickEditPrice(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveQuickPriceEdit(ins);
                                      if (e.key === 'Escape') setQuickEditInsumoId(null);
                                    }}
                                    className="w-24 px-2 py-1 text-right font-mono text-xs border border-slate-400 rounded-md focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => saveQuickPriceEdit(ins)}
                                    className="p-1 rounded-md bg-slate-900 text-white hover:bg-slate-800"
                                    title="Guardar nuevo precio y recalcular"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setQuickEditInsumoId(null)}
                                    className="p-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"
                                    title="Cancelar"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => startQuickPriceEdit(ins)}
                                    className="group inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-slate-900 hover:text-amber-700 transition-colors"
                                    title="Clic para actualizar costo y recalcular modelos"
                                  >
                                    <span>{formatUSD(ins.costoUnitarioUSD)}</span>
                                    <Pencil className="w-3 h-3 text-slate-400 opacity-70 group-hover:opacity-100 group-hover:text-amber-600" />
                                  </button>
                                  {bcvRate > 0 && (
                                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                                      {formatBs(ins.costoUnitarioUSD, bcvRate)}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono tabular-nums text-xs text-slate-600">
                              ${costoConsumo.toFixed(costoConsumo < 0.05 ? 4 : 3)} / {consumoUnit}
                            </td>
                            <td className="py-3 px-3.5 text-center font-mono tabular-nums text-xs text-slate-600">
                              {usageCount} {usageCount === 1 ? 'modelo' : 'modelos'}
                            </td>
                            <td className="py-3 px-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openRestockModal(ins)}
                                  className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors whitespace-nowrap"
                                  title="Ingresar compra / reponer stock"
                                >
                                  + Stock
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditInsumoModal(ins)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                                  title="Editar insumo"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteConfirm({
                                      kind: 'insumo',
                                      id: ins.id,
                                      label: ins.nombre,
                                      warning:
                                        usageCount > 0
                                          ? `Este insumo está en ${usageCount} ${
                                              usageCount === 1 ? 'ficha técnica' : 'fichas técnicas'
                                            }. Al eliminarlo, esas fichas se recalcularán sin este material.`
                                          : undefined,
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Eliminar insumo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredInsumos.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                            No hay materias primas que coincidan con el filtro actual.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== VISTA 2: FICHAS TÉCNICAS POR MODELO ==================== */}
        {subTab === 'fichas' && (
          <div className="p-4 sm:p-5">
            {fichasForros.length === 0 ? (
              <div className="py-12 px-4 text-center max-w-lg mx-auto">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Sin fichas técnicas por modelo todavía
                </h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Crea la ficha técnica de cada modelo (Bera SBR, Empire Horse, TX 200) indicando
                  semicuero, merma de corte, hilo, pago de corte, costura, CIF y margen de ganancia
                  deseado para obtener el costo real en USD/Bs y el precio sugerido.
                </p>
                <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={openCreateFichaModal}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Crear primera ficha técnica
                  </button>
                  {insumosForros.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setSubTab('insumos')}
                      className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      Ir a Catálogo de Materia Prima
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {filteredFichas.map(({ ficha, breakdown }) => {
                  const linkedProduct = ficha.productoInventarioId
                    ? productById.get(ficha.productoInventarioId)
                    : undefined;
                  const marginPctConfig =
                    typeof ficha.margenGananciaPct === 'number' && ficha.margenGananciaPct > 0
                      ? ficha.margenGananciaPct
                      : null;
                  const salePriceUSD =
                    marginPctConfig !== null
                      ? calculateSuggestedSalePriceFromMargin(
                          breakdown.costoTotalCalculadoUSD,
                          marginPctConfig
                        )
                      : typeof ficha.precioVentaSugeridoUSD === 'number' &&
                        ficha.precioVentaSugeridoUSD > 0
                      ? ficha.precioVentaSugeridoUSD
                      : 0;
                  const profitUSD =
                    salePriceUSD > 0
                      ? Math.round((salePriceUSD - breakdown.costoTotalCalculadoUSD) * 100) / 100
                      : 0;
                  const effectiveMarginPct =
                    salePriceUSD > 0
                      ? Math.round((profitUSD / salePriceUSD) * 1000) / 10
                      : 0;

                  return (
                    <div
                      key={ficha.id}
                      className="border border-slate-200 rounded-xl bg-white flex flex-col justify-between overflow-hidden"
                    >
                      <div className="p-4 space-y-3.5">
                        {/* Model Header & Total Unit Cost */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-slate-900 truncate">
                              {ficha.modeloMoto}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 truncate">
                              {linkedProduct
                                ? `Inventario: ${linkedProduct.name} · Stock: ${linkedProduct.stock} und`
                                : 'Sin producto vinculado en inventario'}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[11px] font-medium text-slate-500">
                              Costo Unitario
                            </div>
                            <div className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                              {formatUSD(breakdown.costoTotalCalculadoUSD)}
                            </div>
                            {bcvRate > 0 && (
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {formatBs(breakdown.costoTotalCalculadoUSD, bcvRate)}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Percentage Breakdown Bar + 4 Metrics */}
                        <div className="space-y-2">
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                            {breakdown.pctMateriales > 0 && (
                              <div
                                style={{ width: `${breakdown.pctMateriales}%` }}
                                className="bg-slate-800 h-full"
                                title={`Materiales: ${breakdown.pctMateriales}%`}
                              />
                            )}
                            {breakdown.pctCorte > 0 && (
                              <div
                                style={{ width: `${breakdown.pctCorte}%` }}
                                className="bg-amber-500 h-full"
                                title={`Corte: ${breakdown.pctCorte}%`}
                              />
                            )}
                            {breakdown.pctCostura > 0 && (
                              <div
                                style={{ width: `${breakdown.pctCostura}%` }}
                                className="bg-sky-600 h-full"
                                title={`Costura: ${breakdown.pctCostura}%`}
                              />
                            )}
                            {breakdown.pctIndirecto > 0 && (
                              <div
                                style={{ width: `${breakdown.pctIndirecto}%` }}
                                className="bg-slate-400 h-full"
                                title={`CIF / Indirectos: ${breakdown.pctIndirecto}%`}
                              />
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>Materiales</span>
                                <span className="font-mono font-semibold text-slate-700">
                                  {breakdown.pctMateriales}%
                                </span>
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {formatUSD(breakdown.costoMaterialesUSD)}
                              </div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>Corte</span>
                                <span className="font-mono font-semibold text-amber-700">
                                  {breakdown.pctCorte}%
                                </span>
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {formatUSD(breakdown.pagoCorteUSD)}
                              </div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>Costura</span>
                                <span className="font-mono font-semibold text-sky-700">
                                  {breakdown.pctCostura}%
                                </span>
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {formatUSD(breakdown.pagoCosturaUSD)}
                              </div>
                            </div>
                            <div className="bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>CIF / Ind.</span>
                                <span className="font-mono font-semibold text-slate-600">
                                  {breakdown.pctIndirecto}%
                                </span>
                              </div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {formatUSD(breakdown.costoIndirectoUSD)}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Recipe Materials Table */}
                        <div className="border border-slate-200 rounded-lg overflow-hidden">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                                <th className="py-1.5 px-2.5 text-left">Material</th>
                                <th className="py-1.5 px-2.5 text-right">Neto + Merma</th>
                                <th className="py-1.5 px-2.5 text-right">Consumo Bruto</th>
                                <th className="py-1.5 px-2.5 text-right">Costo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {breakdown.lines.map((line, idx) => {
                                const matchedInsumo = insumoById.get(line.insumoId);
                                return (
                                <tr key={`${ficha.id}-mat-${idx}`}>
                                  <td className="py-1.5 px-2.5 text-slate-800 font-medium">
                                    <div className="flex items-center gap-2">
                                      {matchedInsumo?.imagenUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewPhoto({
                                              url: matchedInsumo.imagenUrl!,
                                              title: matchedInsumo.nombre,
                                              subtitle: `${
                                                CATEGORIA_LABELS[matchedInsumo.categoria || 'otro']
                                              } · ${formatUSD(matchedInsumo.costoUnitarioUSD)} / ${
                                                UNIDAD_LABELS[matchedInsumo.unidad]
                                              }`,
                                            })
                                          }
                                          className="w-6 h-6 rounded overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                                          title="Ver foto del insumo"
                                        >
                                          <ResilientInsumoPhoto
                                            url={matchedInsumo.imagenUrl}
                                            alt={matchedInsumo.nombre}
                                            className="w-full h-full object-cover"
                                            fallbackSize={240}
                                          />
                                        </button>
                                      )}
                                      <span>
                                        {line.insumoNombre}
                                        {line.missingInsumo && (
                                          <span className="ml-1.5 text-[10px] text-red-600 font-normal">
                                            (eliminado)
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                                    {line.cantidadNeta} {line.consumoUnitLabel}
                                    {line.porcentajeMerma > 0 && (
                                      <span className="text-slate-400">
                                        {' '}
                                        +{line.porcentajeMerma}%
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                                    {formatQty(line.cantidadBruta)} {line.consumoUnitLabel}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                    {formatUSD(line.costoLineaUSD)}
                                  </td>
                                </tr>
                                );
                              })}
                              {breakdown.lines.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={4}
                                    className="py-2.5 px-2.5 text-center text-slate-400"
                                  >
                                    Sin materiales asignados
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* Suggested Sale Price & Profit Strip */}
                        {salePriceUSD > 0 && (
                          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="text-slate-600">
                              PVP Sugerido ({effectiveMarginPct}% margen):{' '}
                              <strong className="font-mono tabular-nums text-slate-900">
                                {formatUSD(salePriceUSD)}
                              </strong>
                              {bcvRate > 0 && (
                                <span className="ml-1.5 font-mono tabular-nums text-slate-500">
                                  ({formatBs(salePriceUSD, bcvRate)})
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                profitUSD >= 0 ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              Ganancia: {formatUSD(profitUSD)} / pza
                            </span>
                          </div>
                        )}

                        {ficha.notas && (
                          <p className="text-xs text-slate-500 line-clamp-2">{ficha.notas}</p>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openCreateLoteModal(ficha.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          >
                            <Factory className="w-3.5 h-3.5" />
                            Fabricar Lote
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSyncFichaToInventory(ficha)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap"
                            title="Actualizar costo y precio sugerido en Inventario de Tienda (o crear producto si no existe)"
                          >
                            <RefreshCw className="w-3 h-3" />
                            {linkedProduct ? 'Actualizar PVP' : 'Crear en Inventario'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditFichaModal(ficha)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-200/70 transition-colors flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                kind: 'ficha',
                                id: ficha.id,
                                label: ficha.modeloMoto,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Eliminar ficha"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredFichas.length === 0 && (
                  <div className="col-span-full py-8 text-center text-xs text-slate-500">
                    No hay fichas técnicas que coincidan con "{searchTerm}".
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== VISTA 3: ÓRDENES DE PRODUCCIÓN Y DESTAJO SEMANAL ==================== */}
        {subTab === 'lotes' && (
          <div className="p-4 sm:p-5 space-y-6">
            {/* A. RESUMEN SEMANAL DE PAGO POR DESTAJO */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-slate-600" />
                    Resumen de Pago Semanal por Destajo (Cortadores y Costureros)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    Del {activePayrollRange.start} al {activePayrollRange.end} ·{' '}
                    {weeklyPayrollSummary.lotesInRangeCount} lotes ·{' '}
                    {weeklyPayrollSummary.totalPiezasLotes} forros fabricados
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center bg-white border border-slate-200 p-0.5 rounded-lg">
                    {(
                      [
                        ['this_week', 'Esta semana'],
                        ['last_week', 'Semana pasada'],
                        ['last_30', '30 días'],
                        ['custom', 'Rango'],
                      ] as Array<[PayrollRangePreset, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPayrollPreset(key)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          payrollPreset === key
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {weeklyPayrollSummary.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyWeeklyPayroll}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Resumen
                    </button>
                  )}
                </div>
              </div>

              {payrollPreset === 'custom' && (
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <label className="flex items-center gap-1.5 text-slate-600">
                    Desde:
                    <input
                      type="date"
                      value={payrollStart}
                      onChange={(e) => setPayrollStart(e.target.value)}
                      className="px-2 py-1 border border-slate-300 rounded-md font-mono text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-600">
                    Hasta:
                    <input
                      type="date"
                      value={payrollEnd}
                      onChange={(e) => setPayrollEnd(e.target.value)}
                      className="px-2 py-1 border border-slate-300 rounded-md font-mono text-xs"
                    />
                  </label>
                </div>
              )}

              {weeklyPayrollSummary.rows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No hay lotes fabricados en el período seleccionado ({activePayrollRange.start} al{' '}
                  {activePayrollRange.end}).
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-2.5 px-3.5">Trabajador</th>
                        <th className="py-2.5 px-3.5 text-center">Lotes</th>
                        <th className="py-2.5 px-3.5 text-right">Corte (Piezas / USD)</th>
                        <th className="py-2.5 px-3.5 text-right">Costura (Piezas / USD)</th>
                        <th className="py-2.5 px-3.5 text-right">Total a Pagar (USD)</th>
                        <th className="py-2.5 px-3.5 text-right">Equivalente Bs.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {weeklyPayrollSummary.rows.map((row) => (
                        <tr key={row.key} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-slate-900">{row.nombre}</div>
                            <div className="text-[11px] text-slate-500">
                              {[
                                row.piezasCortadas > 0 ? 'Cortador' : '',
                                row.piezasCosidas > 0 ? 'Costurero' : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-mono tabular-nums text-xs text-slate-600">
                            {row.lotesCount}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs">
                            {row.piezasCortadas > 0 ? (
                              <span>
                                <span className="text-slate-500">{row.piezasCortadas} pzas · </span>
                                <strong className="text-slate-900">
                                  {formatUSD(row.pagoCorteUSD)}
                                </strong>
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs">
                            {row.piezasCosidas > 0 ? (
                              <span>
                                <span className="text-slate-500">{row.piezasCosidas} pzas · </span>
                                <strong className="text-slate-900">
                                  {formatUSD(row.pagoCosturaUSD)}
                                </strong>
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-slate-900">
                            {formatUSD(row.totalPagarUSD)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-xs text-slate-600">
                            {bcvRate > 0 ? formatBs(row.totalPagarUSD, bcvRate) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-xs text-slate-900">
                        <td className="py-2.5 px-3.5" colSpan={2}>
                          Total Nómina Destajo del Período
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {formatUSD(weeklyPayrollSummary.totalCorteUSD)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {formatUSD(weeklyPayrollSummary.totalCosturaUSD)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-sm font-bold">
                          {formatUSD(weeklyPayrollSummary.totalGeneralUSD)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-600">
                          {bcvRate > 0
                            ? formatBs(weeklyPayrollSummary.totalGeneralUSD, bcvRate)
                            : '—'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* B. HISTORIAL DE LOTES DE PRODUCCIÓN */}
            {ordenesFabricacionForros.length === 0 ? (
              <div className="py-10 px-4 text-center max-w-lg mx-auto border border-dashed border-slate-200 rounded-xl">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                  <Factory className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Sin órdenes de producción registradas
                </h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Al registrar un lote fabricado, el sistema descuenta automáticamente el semicuero
                  e hilo del inventario de materia prima, suma los forros terminados al inventario
                  de productos listos para la venta y acumula el pago semanal por destajo.
                </p>
                <div className="mt-5 flex justify-center">
                  {fichasForros.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => openCreateLoteModal()}
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Registrar primer lote
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubTab('fichas')}
                      className="px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      Crear primero una ficha técnica
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Historial de Lotes Fabricados ({filteredLotes.length})
                  </h4>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-2.5 px-3.5">Fecha / Lote</th>
                        <th className="py-2.5 px-3.5">Modelo / Movimiento</th>
                        <th className="py-2.5 px-3.5 text-right">Cantidad</th>
                        <th className="py-2.5 px-3.5">Cortador</th>
                        <th className="py-2.5 px-3.5">Costurero</th>
                        <th className="py-2.5 px-3.5 text-right">Costo Total Lote</th>
                        <th className="py-2.5 px-3.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredLotes.map((orden) => {
                        const ficha = fichasForros.find((f) => f.id === orden.fichaForroId);
                        const modeloLabel =
                          orden.modeloMotoSnapshot || ficha?.modeloMoto || 'Modelo eliminado';
                        const loteCode = `LOTE-${orden.id.slice(-6).toUpperCase()}`;

                        return (
                          <tr key={orden.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3 px-3.5">
                              <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                                {orden.fecha}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">{loteCode}</div>
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="font-medium text-slate-900">{modeloLabel}</div>
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                                {orden.materiaPrimaDescontada && <span>MP descontada</span>}
                                {orden.materiaPrimaDescontada && orden.inventarioProductosSumado && (
                                  <span aria-hidden="true">·</span>
                                )}
                                {orden.inventarioProductosSumado && (
                                  <span className="text-emerald-700 font-medium">
                                    +{orden.cantidadFabricada} a Inventario
                                    {orden.productoNombreSnapshot
                                      ? ` (${orden.productoNombreSnapshot})`
                                      : ''}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {orden.cantidadFabricada} und
                            </td>
                            <td className="py-3 px-3.5 text-xs">
                              <div className="font-medium text-slate-800">
                                {orden.cortadorNombre}
                              </div>
                              {typeof orden.pagoCorteTotalUSD === 'number' &&
                                orden.pagoCorteTotalUSD > 0 && (
                                  <div className="font-mono tabular-nums text-slate-500">
                                    {formatUSD(orden.pagoCorteTotalUSD)}
                                  </div>
                                )}
                            </td>
                            <td className="py-3 px-3.5 text-xs">
                              <div className="font-medium text-slate-800">
                                {orden.costureroNombre}
                              </div>
                              {typeof orden.pagoCosturaTotalUSD === 'number' &&
                                orden.pagoCosturaTotalUSD > 0 && (
                                  <div className="font-mono tabular-nums text-slate-500">
                                    {formatUSD(orden.pagoCosturaTotalUSD)}
                                  </div>
                                )}
                            </td>
                            <td className="py-3 px-3.5 text-right">
                              <div className="font-mono tabular-nums font-bold text-slate-900">
                                {formatUSD(orden.costoTotalLoteUSD)}
                              </div>
                              {bcvRate > 0 && (
                                <div className="font-mono tabular-nums text-[11px] text-slate-500">
                                  {formatBs(orden.costoTotalLoteUSD, bcvRate)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setViewingLote(orden)}
                                  className="px-2 py-1 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                                >
                                  Detalle
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteConfirm({
                                      kind: 'lote',
                                      id: orden.id,
                                      label: `${loteCode} (${modeloLabel})`,
                                      warning:
                                        'Se revertirá automáticamente el descuento de materia prima, se restarán las unidades del inventario de tienda y se removerán las comisiones pendientes de este lote.',
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Eliminar lote y revertir inventario"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredLotes.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                            No hay órdenes de producción que coincidan con "{searchTerm}".
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================== MODAL: CREAR / EDITAR MATERIA PRIMA ==================== */}
      {isInsumoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingInsumo ? 'Editar Materia Prima' : 'Nueva Materia Prima'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Toca el botón <strong>Ayuda (?)</strong> en cualquier casilla para ver qué llenar.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleHelpGroup(INSUMO_HELP_KEYS)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    isHelpGroupOpen(INSUMO_HELP_KEYS)
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {isHelpGroupOpen(INSUMO_HELP_KEYS) ? 'Ocultar todas' : 'Ver todas'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsInsumoModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveInsumo} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Foto del Insumo (opcional) */}
              <div>
                <FieldLabelHelp
                  helpKey="ins_foto"
                  label="Foto del Insumo (opcional)"
                  openMap={openHelpMap}
                  onToggle={toggleHelpKey}
                />

                <input
                  ref={insPhotoFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadInsumoPhoto}
                  className="hidden"
                />
                <input
                  ref={insPhotoCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleUploadInsumoPhoto}
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                  {insImagenUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewPhoto({
                          url: insImagenUrl,
                          title: insNombre.trim() || 'Vista previa del insumo',
                        })
                      }
                      className="group relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0"
                      title="Clic para ampliar foto"
                    >
                      <ResilientInsumoPhoto
                        url={insImagenUrl}
                        alt={insNombre || 'Insumo'}
                        className="w-full h-full object-cover"
                        fallbackSize={600}
                      />
                      <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                        <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                    </button>
                  ) : (
                    <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 shrink-0">
                      {insPhotoUploading ? (
                        <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                      ) : (
                        <>
                          <ImageIcon className="w-5 h-5" />
                          <span className="text-[10px] mt-0.5">Sin foto</span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-2 w-full">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={insPhotoUploading}
                        onClick={() => insPhotoCameraInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {insPhotoUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        Tomar foto
                      </button>
                      <button
                        type="button"
                        disabled={insPhotoUploading}
                        onClick={() => insPhotoFileInputRef.current?.click()}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Subir imagen
                      </button>
                      <button
                        type="button"
                        disabled={insPhotoUploading}
                        onClick={() => {
                          setShowInsPhotoLinkBox((v) => !v);
                          setInsPhotoError(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          showInsPhotoLinkBox
                            ? 'bg-sky-50 border-sky-300 text-sky-800'
                            : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Pegar enlace
                      </button>
                      {insImagenUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setInsImagenUrl('');
                            setInsPhotoError(null);
                          }}
                          className="px-2 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Quitar
                        </button>
                      )}
                    </div>

                    {insPhotoUploading && (
                      <p className="text-[11px] text-slate-600">
                        Comprimiendo y subiendo foto del insumo...
                      </p>
                    )}

                    {showInsPhotoLinkBox && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={insPhotoLinkInput}
                          onChange={(e) => setInsPhotoLinkInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyInsumoPhotoLink();
                            }
                          }}
                          placeholder="https://... (Drive, Cloudinary, ImgBB o URL directa)"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                        />
                        <button
                          type="button"
                          onClick={handleApplyInsumoPhotoLink}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
                        >
                          Usar
                        </button>
                      </div>
                    )}

                    {insPhotoError && (
                      <p className="text-[11px] text-red-600 leading-snug">{insPhotoError}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <FieldLabelHelp
                    helpKey="ins_categoria"
                    label="Tipo / Categoría *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <select
                    value={insCategoria}
                    onChange={(e) => handleCategoriaChange(e.target.value as InsumoCategoria)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="semicuero">Semicuero (Rollo)</option>
                    <option value="hilo">Hilo (Cono)</option>
                    <option value="vivo">Vivo / Ribete</option>
                    <option value="elastico">Elástico</option>
                    <option value="empaque">Empaque / Etiqueta</option>
                    <option value="otro">Otro insumo</option>
                  </select>
                </div>

                <div className="sm:col-span-7">
                  <FieldLabelHelp
                    helpKey="ins_nombre"
                    label="Nombre del Insumo *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="text"
                    required
                    value={insNombre}
                    onChange={(e) => setInsNombre(e.target.value)}
                    placeholder="Ej: Semicuero Negro Antideslizante"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabelHelp
                    helpKey="ins_unidad"
                    label="Unidad Compra *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <select
                    value={insUnidad}
                    onChange={(e) => handleUnidadChange(e.target.value as InsumoUnidad)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="metro">Metro</option>
                    <option value="cono">Cono</option>
                    <option value="unidad">Unidad</option>
                  </select>
                </div>

                <div>
                  <FieldLabelHelp
                    helpKey="ins_rendimiento"
                    label="Rendimiento *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={insRendimiento}
                    onChange={(e) => {
                      const nextRend = e.target.value;
                      setInsRendimiento(nextRend);
                      if (!editingInsumo && !insExpenseTotalManual) {
                        setInsExpenseTotalUSD(
                          computeSuggestedInsExpenseUSD(insStock, nextRend, insCosto)
                        );
                      }
                    }}
                    placeholder={insUnidad === 'cono' ? '1500' : '1'}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <FieldLabelHelp
                    helpKey="ins_costo"
                    label="Costo (USD) *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={insCosto}
                    onChange={(e) => {
                      const nextCosto = e.target.value;
                      setInsCosto(nextCosto);
                      if (!editingInsumo && !insExpenseTotalManual) {
                        setInsExpenseTotalUSD(
                          computeSuggestedInsExpenseUSD(insStock, insRendimiento, nextCosto)
                        );
                      }
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabelHelp
                    helpKey="ins_stock"
                    label={`Existencia (${getInsumoConsumoUnitLabel({
                      unidad: insUnidad,
                      rendimientoPorUnidad: parseFloat(insRendimiento) || 1,
                    })})`}
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={insStock}
                    onChange={(e) => {
                      const nextStock = e.target.value;
                      setInsStock(nextStock);
                      if (!editingInsumo && !insExpenseTotalManual) {
                        setInsExpenseTotalUSD(
                          computeSuggestedInsExpenseUSD(nextStock, insRendimiento, insCosto)
                        );
                      }
                    }}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div>
                  <FieldLabelHelp
                    helpKey="ins_stock_min"
                    label="Alerta Mínimo"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={insStockMin}
                    onChange={(e) => setInsStockMin(e.target.value)}
                    placeholder="Ej: 5"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              {/* Proveedor con lista guardada y opción de guardar */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <FieldLabelHelp
                  helpKey="ins_proveedor"
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-slate-600" />
                      <span>Proveedor a quien se compró (opcional)</span>
                    </span>
                  }
                  openMap={openHelpMap}
                  onToggle={toggleHelpKey}
                />

                {supplierChoices.length > 0 && (
                  <select
                    value={
                      supplierChoices.find(
                        (s) => s.toLowerCase() === insProveedor.trim().toLowerCase()
                      ) || ''
                    }
                    onChange={(e) => setInsProveedor(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-500"
                  >
                    <option value="">-- Seleccionar proveedor guardado o escribir nuevo --</option>
                    {supplierChoices.map((supName) => (
                      <option key={supName} value={supName}>
                        {supName}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={insProveedor}
                    onChange={(e) => setInsProveedor(e.target.value)}
                    placeholder="Ej: Textil Centro, Distribuidora El Hilo..."
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  />
                  {insProveedor.trim() &&
                    !savedMaterialSupplierSet.has(insProveedor.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = addMaterialSupplier(insProveedor);
                          if (res.supplier) {
                            setInsProveedor(res.supplier);
                            showToast(
                              `Proveedor "${res.supplier}" guardado para futuras compras.`,
                              'success'
                            );
                          }
                        }}
                        className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Guardar ahora
                      </button>
                    )}
                </div>

                {insProveedor.trim() &&
                  (savedMaterialSupplierSet.has(insProveedor.trim().toLowerCase()) ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-700">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        Proveedor guardado para futuras compras
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteMaterialSupplier(insProveedor.trim())}
                        className="text-slate-500 hover:text-red-600 underline"
                      >
                        Quitar de guardados
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={insSaveSupplier}
                        onChange={(e) => setInsSaveSupplier(e.target.checked)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                      />
                      <span>Guardar este proveedor para futuras compras</span>
                    </label>
                  ))}
              </div>

              {/* Registro de gasto y descuento en Tesorería al ingresar nueva materia prima */}
              {!editingInsumo && (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={insRecordExpense}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setInsRecordExpense(checked);
                          if (checked && !insTreasuryAccountId && treasuryAccounts.length > 0) {
                            setInsTreasuryAccountId(getDefaultTreasuryAccountId(treasuryAccounts));
                          }
                        }}
                        className="mt-0.5 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-500"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>Registrar en Gastos del Negocio y descontar de Tesorería</span>
                        </span>
                        <span className="text-[11px] text-slate-600 block mt-0.5">
                          Selecciona de qué cuenta salió el dinero para descontar el saldo y anotar el gasto.
                        </span>
                      </div>
                    </label>
                    <FieldLabelHelp
                      helpKey="ins_compra_tesoreria"
                      label=""
                      openMap={openHelpMap}
                      onToggle={toggleHelpKey}
                      compact
                    />
                  </div>

                  {insRecordExpense && (
                    <div className="space-y-2.5 pt-1 border-t border-emerald-200/80">
                      {treasuryAccounts.length === 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                          <span>
                            Al guardar se crearán tus cuentas base de Tesorería automáticamente.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const created = initializeDefaultTreasuryAccounts();
                              if (created.length > 0) {
                                setInsTreasuryAccountId(getDefaultTreasuryAccountId(created));
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold shrink-0"
                          >
                            Inicializar cuentas
                          </button>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            ¿De qué cuenta se gastó? *
                          </label>
                          <select
                            value={insTreasuryAccountId}
                            onChange={(e) => setInsTreasuryAccountId(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-emerald-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                          >
                            {treasuryAccounts.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.name} — Disp.:{' '}
                                {formatTreasuryAccountNative(acc, Number(acc.nativeBalance) || 0)}
                                {acc.currency === 'BS' && bcvRate > 0
                                  ? ` (${formatUSD((Number(acc.nativeBalance) || 0) / bcvRate)})`
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Total pagado (USD) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={insExpenseTotalUSD}
                            onChange={(e) => {
                              setInsExpenseTotalUSD(e.target.value);
                              setInsExpenseTotalManual(true);
                            }}
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                          />
                          {bcvRate > 0 && (parseFloat(insExpenseTotalUSD) || 0) > 0 && (
                            <p className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                              {formatBs(parseFloat(insExpenseTotalUSD) || 0, bcvRate)}
                            </p>
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Fecha de compra
                          </label>
                          <input
                            type="date"
                            value={insExpenseDate}
                            onChange={(e) => setInsExpenseDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Ref. / Factura (opc.)
                          </label>
                          <input
                            type="text"
                            value={insExpenseReference}
                            onChange={(e) => setInsExpenseReference(e.target.value)}
                            placeholder="Ej: 045812"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      {(() => {
                        const selectedAcc = treasuryAccounts.find(
                          (a) => a.id === insTreasuryAccountId
                        );
                        const spendUSD = parseFloat(insExpenseTotalUSD) || 0;
                        if (!selectedAcc || spendUSD <= 0) {
                          return (
                            <p className="text-[11px] text-slate-600 leading-snug">
                              Ingresa la existencia comprada o el monto total pagado en USD. Si solo
                              estás catalogando sin compra hoy, desmarca la casilla superior.
                            </p>
                          );
                        }
                        const deltaNative =
                          selectedAcc.currency === 'BS'
                            ? spendUSD * (bcvRate > 0 ? bcvRate : 1)
                            : spendUSD;
                        const projected = (Number(selectedAcc.nativeBalance) || 0) - deltaNative;
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                            <span className="text-slate-600">
                              Saldo estimado en <strong>{selectedAcc.name}</strong>:
                            </span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                projected < 0 ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {formatTreasuryAccountNative(selectedAcc, projected)}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* Live Cost-per-Consumption Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Costo por{' '}
                  {getInsumoConsumoUnitLabel({
                    unidad: insUnidad,
                    rendimientoPorUnidad: parseFloat(insRendimiento) || 1,
                  })}{' '}
                  consumido:
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  ${insumoModalConsumptionCost.toFixed(insumoModalConsumptionCost < 0.05 ? 4 : 3)} /{' '}
                  {getInsumoConsumoUnitLabel({
                    unidad: insUnidad,
                    rendimientoPorUnidad: parseFloat(insRendimiento) || 1,
                  })}
                </span>
              </div>

              {editingInsumo && (insumoUsageCount.get(editingInsumo.id) || 0) > 0 && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Al guardar, se recalcularán automáticamente{' '}
                  <strong>{insumoUsageCount.get(editingInsumo.id)}</strong>{' '}
                  {(insumoUsageCount.get(editingInsumo.id) || 0) === 1
                    ? 'ficha técnica'
                    : 'fichas técnicas'}{' '}
                  que usan este material.
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInsumoModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  {editingInsumo ? 'Guardar y Recalcular' : 'Guardar Materia Prima'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: REPONER STOCK DE MATERIA PRIMA ==================== */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Ingresar Compra / Reponer Stock
                </h3>
                <p className="text-xs text-slate-500">{restockTarget.nombre}</p>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRestock} className="flex-1 overflow-y-auto p-5 space-y-4">
              {restockTarget.rendimientoPorUnidad > 1 && (
                <div>
                  <FieldLabelHelp
                    helpKey="restock_modo"
                    label="Forma de ingreso"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <div className="inline-flex w-full bg-slate-100 p-1 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setRestockMode('compra');
                        if (!restockTotalManual) {
                          setRestockTotalUSD(
                            computeSuggestedRestockUSD(restockTarget, restockUnits, 'compra')
                          );
                        }
                      }}
                      className={`flex-1 py-1.5 rounded-md font-semibold ${
                        restockMode === 'compra'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Por {UNIDAD_LABELS[restockTarget.unidad]} (
                      {restockTarget.rendimientoPorUnidad}{' '}
                      {getInsumoConsumoUnitLabel(restockTarget)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestockMode('consumo');
                        if (!restockTotalManual) {
                          setRestockTotalUSD(
                            computeSuggestedRestockUSD(restockTarget, restockUnits, 'consumo')
                          );
                        }
                      }}
                      className={`flex-1 py-1.5 rounded-md font-semibold ${
                        restockMode === 'consumo'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Directo en {getInsumoConsumoUnitLabel(restockTarget)}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <FieldLabelHelp
                  helpKey="restock_cantidad"
                  label={`Cantidad comprada / a sumar (${
                    restockMode === 'compra'
                      ? `${UNIDAD_LABELS[restockTarget.unidad]}s`
                      : getInsumoConsumoUnitLabel(restockTarget)
                  })`}
                  openMap={openHelpMap}
                  onToggle={toggleHelpKey}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  autoFocus
                  value={restockUnits}
                  onChange={(e) => {
                    const nextUnits = e.target.value;
                    setRestockUnits(nextUnits);
                    if (!restockTotalManual) {
                      setRestockTotalUSD(
                        computeSuggestedRestockUSD(restockTarget, nextUnits, restockMode)
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1 font-mono tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Stock actual:</span>
                  <span>
                    {formatQty(restockTarget.stockDisponible || 0)}{' '}
                    {getInsumoConsumoUnitLabel(restockTarget)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Se sumarán:</span>
                  <span>
                    +
                    {formatQty(
                      restockMode === 'compra'
                        ? (parseFloat(restockUnits) || 0) * restockTarget.rendimientoPorUnidad
                        : parseFloat(restockUnits) || 0
                    )}{' '}
                    {getInsumoConsumoUnitLabel(restockTarget)}
                  </span>
                </div>
              </div>

              {/* Proveedor del material comprado + guardar para futuras compras */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <FieldLabelHelp
                  helpKey="restock_proveedor"
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-slate-600" />
                      <span>Proveedor a quien se compró</span>
                    </span>
                  }
                  openMap={openHelpMap}
                  onToggle={toggleHelpKey}
                />

                {supplierChoices.length > 0 && (
                  <select
                    value={
                      supplierChoices.find(
                        (s) => s.toLowerCase() === restockProveedor.trim().toLowerCase()
                      ) || ''
                    }
                    onChange={(e) => setRestockProveedor(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-slate-500"
                  >
                    <option value="">-- Seleccionar proveedor guardado o escribir nuevo --</option>
                    {supplierChoices.map((supName) => (
                      <option key={supName} value={supName}>
                        {supName}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={restockProveedor}
                    onChange={(e) => setRestockProveedor(e.target.value)}
                    placeholder="Nombre del proveedor (ej: Textil Centro)"
                    className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  />
                  {restockProveedor.trim() &&
                    !savedMaterialSupplierSet.has(restockProveedor.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = addMaterialSupplier(restockProveedor);
                          if (res.supplier) {
                            setRestockProveedor(res.supplier);
                            showToast(
                              `Proveedor "${res.supplier}" guardado para futuras compras.`,
                              'success'
                            );
                          }
                        }}
                        className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        Guardar ahora
                      </button>
                    )}
                </div>

                {restockProveedor.trim() &&
                  (savedMaterialSupplierSet.has(restockProveedor.trim().toLowerCase()) ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-700">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        Proveedor guardado para futuras compras
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteMaterialSupplier(restockProveedor.trim())}
                        className="text-slate-500 hover:text-red-600 underline"
                      >
                        Quitar de guardados
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={restockSaveSupplier}
                        onChange={(e) => setRestockSaveSupplier(e.target.checked)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-500"
                      />
                      <span>Guardar este proveedor para futuras compras</span>
                    </label>
                  ))}
              </div>

              {/* Registro en Gastos del Negocio y descuento de Tesorería */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={restockRecordExpense}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRestockRecordExpense(checked);
                        if (checked && !restockTreasuryAccountId && treasuryAccounts.length > 0) {
                          setRestockTreasuryAccountId(
                            getDefaultTreasuryAccountId(treasuryAccounts)
                          );
                        }
                      }}
                      className="mt-0.5 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-500"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>Registrar en Gastos del Negocio y descontar de Tesorería</span>
                      </span>
                      <span className="text-[11px] text-slate-600 block mt-0.5">
                        Crea el gasto bajo "Compra Materia Prima (Tapicería)" y descuenta el monto
                        de la cuenta seleccionada.
                      </span>
                    </div>
                  </label>
                  <FieldLabelHelp
                    helpKey="restock_tesoreria"
                    label=""
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                    compact
                  />
                </div>

                {restockRecordExpense && (
                  <div className="space-y-2.5 pt-1 border-t border-emerald-200/80">
                    {treasuryAccounts.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                        <span>
                          Al guardar se crearán tus cuentas base de Tesorería automáticamente.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const created = initializeDefaultTreasuryAccounts();
                            if (created.length > 0) {
                              setRestockTreasuryAccountId(getDefaultTreasuryAccountId(created));
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold shrink-0"
                        >
                          Inicializar cuentas
                        </button>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          ¿De qué cuenta se gastó? *
                        </label>
                        <select
                          value={restockTreasuryAccountId}
                          onChange={(e) => setRestockTreasuryAccountId(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-medium bg-white border border-emerald-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                        >
                          {treasuryAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} — Disp.:{' '}
                              {formatTreasuryAccountNative(acc, Number(acc.nativeBalance) || 0)}
                              {acc.currency === 'BS' && bcvRate > 0
                                ? ` (${formatUSD((Number(acc.nativeBalance) || 0) / bcvRate)})`
                                : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Monto gastado (USD) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required={restockRecordExpense}
                          value={restockTotalUSD}
                          onChange={(e) => {
                            setRestockTotalUSD(e.target.value);
                            setRestockTotalManual(true);
                          }}
                          placeholder="0.00"
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                        />
                        {bcvRate > 0 && (parseFloat(restockTotalUSD) || 0) > 0 && (
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatBs(parseFloat(restockTotalUSD) || 0, bcvRate)}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Fecha de compra
                        </label>
                        <input
                          type="date"
                          value={restockDate}
                          onChange={(e) => setRestockDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Ref. / Factura (opc.)
                        </label>
                        <input
                          type="text"
                          value={restockReference}
                          onChange={(e) => setRestockReference(e.target.value)}
                          placeholder="Ej: 045812"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    {(() => {
                      const rawQty = parseFloat(restockUnits) || 0;
                      const pUnits =
                        restockMode === 'compra'
                          ? rawQty
                          : rawQty / Math.max(0.0001, restockTarget.rendimientoPorUnidad || 1);
                      const spendUSD = parseFloat(restockTotalUSD) || 0;
                      const impliedUnit = pUnits > 0 ? spendUSD / pUnits : 0;
                      const unitDiffers =
                        pUnits > 0 &&
                        spendUSD > 0 &&
                        Math.abs(impliedUnit - (restockTarget.costoUnitarioUSD || 0)) >= 0.01;
                      const selectedAcc = treasuryAccounts.find(
                        (a) => a.id === restockTreasuryAccountId
                      );
                      const deltaNative =
                        selectedAcc && selectedAcc.currency === 'BS'
                          ? spendUSD * (bcvRate > 0 ? bcvRate : 1)
                          : spendUSD;
                      const projected = selectedAcc
                        ? (Number(selectedAcc.nativeBalance) || 0) - deltaNative
                        : 0;

                      return (
                        <div className="space-y-2">
                          {unitDiffers && (
                            <label className="flex items-center gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={restockUpdateUnitCost}
                                onChange={(e) => setRestockUpdateUnitCost(e.target.checked)}
                                className="rounded border-amber-400 text-amber-700"
                              />
                              <span>
                                Actualizar costo en catálogo de{' '}
                                <strong>{formatUSD(restockTarget.costoUnitarioUSD)}</strong> a{' '}
                                <strong>{formatUSD(impliedUnit)}</strong> /{' '}
                                {UNIDAD_LABELS[restockTarget.unidad].toLowerCase()} (recalcula
                                fichas)
                              </span>
                            </label>
                          )}
                          {selectedAcc && spendUSD > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5">
                              <span className="text-slate-600">
                                Saldo estimado en <strong>{selectedAcc.name}</strong>:
                              </span>
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  projected < 0 ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {formatTreasuryAccountNative(selectedAcc, projected)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Confirmar Ingreso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CREAR / EDITAR FICHA TÉCNICA ==================== */}
      {isFichaModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[92vh] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingFicha
                    ? 'Editar Ficha Técnica por Modelo'
                    : 'Nueva Ficha Técnica por Modelo'}
                </h3>
                <p className="text-xs text-slate-500">
                  Haz clic en <strong>Ayuda (?)</strong> en cada casilla si deseas ver qué colocar
                  con ejemplos claros.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleHelpGroup(FICHA_HELP_KEYS)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    isHelpGroupOpen(FICHA_HELP_KEYS)
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {isHelpGroupOpen(FICHA_HELP_KEYS) ? 'Ocultar ayudas' : 'Ver todas las ayudas'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsFichaModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveFicha}
              className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              {/* Left Form Inputs */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <FieldLabelHelp
                    helpKey="ficha_modelo"
                    label="Modelo de Moto / Forro *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="text"
                    required
                    value={fichaModelo}
                    onChange={(e) => setFichaModelo(e.target.value)}
                    placeholder="Ej: Bera SBR 150, Empire Horse, TX 200 Bicolor"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>

                {/* Materials Section */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs font-semibold text-slate-700">
                        Receta de Materia Prima
                      </label>
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('ficha_materiales')}
                        aria-expanded={Boolean(openHelpMap['ficha_materiales'])}
                        className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-medium transition-colors ${
                          openHelpMap['ficha_materiales']
                            ? 'bg-sky-100 text-sky-800'
                            : 'text-slate-400 hover:text-sky-700 hover:bg-sky-50'
                        }`}
                        title="Clic para ver explicación de la receta"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>{openHelpMap['ficha_materiales'] ? 'Ocultar' : 'Ayuda'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => addFichaMaterialRow('semicuero')}
                        disabled={insumosForros.length === 0}
                        className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-[11px] font-semibold text-slate-700"
                      >
                        + Semicuero
                      </button>
                      <button
                        type="button"
                        onClick={() => addFichaMaterialRow('hilo')}
                        disabled={insumosForros.length === 0}
                        className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-[11px] font-semibold text-slate-700"
                      >
                        + Hilo
                      </button>
                      <button
                        type="button"
                        onClick={() => addFichaMaterialRow()}
                        disabled={insumosForros.length === 0}
                        className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        Otro insumo
                      </button>
                    </div>
                  </div>

                  {openHelpMap['ficha_materiales'] && (
                    <div className="mb-2 p-2.5 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p>{FIELD_HELP.ficha_materiales.description}</p>
                        <p className="text-sky-900">
                          <strong className="font-semibold">Ejemplo:</strong>{' '}
                          {FIELD_HELP.ficha_materiales.example}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('ficha_materiales')}
                        className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Quick column term helpers for Cant. neta & Merma % */}
                  {insumosForros.length > 0 && fichaMateriales.length > 0 && (
                    <div className="mb-2 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>¿Dudas en las columnas?</span>
                        <button
                          type="button"
                          onClick={() => toggleHelpKey('ficha_mat_insumo')}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium transition-colors ${
                            openHelpMap['ficha_mat_insumo']
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                        >
                          <HelpCircle className="w-3 h-3" />
                          Insumo
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleHelpKey('ficha_mat_cant')}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium transition-colors ${
                            openHelpMap['ficha_mat_cant']
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                        >
                          <HelpCircle className="w-3 h-3" />
                          ¿Qué es Cant.?
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleHelpKey('ficha_mat_merma')}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium transition-colors ${
                            openHelpMap['ficha_mat_merma']
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
                          }`}
                        >
                          <HelpCircle className="w-3 h-3" />
                          ¿Qué es Merma %?
                        </button>
                      </div>

                      {openHelpMap['ficha_mat_insumo'] && (
                        <div className="p-2 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] text-slate-700 flex items-start justify-between gap-2">
                          <span>
                            <strong className="text-slate-900">Insumo:</strong>{' '}
                            {FIELD_HELP.ficha_mat_insumo.description}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleHelpKey('ficha_mat_insumo')}
                            className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {openHelpMap['ficha_mat_cant'] && (
                        <div className="p-2 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] text-slate-700 flex items-start justify-between gap-2">
                          <div>
                            <strong className="text-slate-900">Cantidad neta:</strong>{' '}
                            {FIELD_HELP.ficha_mat_cant.description}{' '}
                            <span className="text-sky-900">
                              <strong>Ejemplo:</strong> {FIELD_HELP.ficha_mat_cant.example}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleHelpKey('ficha_mat_cant')}
                            className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {openHelpMap['ficha_mat_merma'] && (
                        <div className="p-2 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] text-slate-700 flex items-start justify-between gap-2">
                          <div>
                            <strong className="text-slate-900">Merma %:</strong>{' '}
                            {FIELD_HELP.ficha_mat_merma.description}{' '}
                            <span className="text-sky-900">
                              <strong>Ejemplo:</strong> {FIELD_HELP.ficha_mat_merma.example}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleHelpKey('ficha_mat_merma')}
                            className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {insumosForros.length === 0 ? (
                    <div className="p-4 rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500">
                      Primero registra materias primas en la pestaña Catálogo de Materia Prima.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {fichaMateriales.map((row, idx) => {
                        const ins = insumosForros.find((i) => i.id === row.insumoId);
                        const unitLabel = ins ? getInsumoConsumoUnitLabel(ins) : 'ud';
                        const lineCalc = fichaModalPreview.breakdown.lines[idx];

                        return (
                          <div
                            key={`mat-row-${idx}`}
                            className="grid grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                          >
                            <div className="col-span-12 sm:col-span-5">
                              <div className="flex items-center justify-between mb-0.5">
                                <label className="block text-[10px] font-medium text-slate-500">
                                  Insumo
                                </label>
                                <button
                                  type="button"
                                  onClick={() => toggleHelpKey('ficha_mat_insumo')}
                                  className="text-slate-400 hover:text-sky-700"
                                  title="¿Qué es Insumo?"
                                >
                                  <HelpCircle className="w-3 h-3" />
                                </button>
                              </div>
                              <select
                                value={row.insumoId}
                                onChange={(e) =>
                                  updateFichaMaterialRow(idx, 'insumoId', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none"
                              >
                                {insumosForros.map((i) => (
                                  <option key={i.id} value={i.id}>
                                    {i.nombre} ({formatUSD(i.costoUnitarioUSD)}/{i.unidad})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="col-span-5 sm:col-span-2">
                              <div className="flex items-center justify-between mb-0.5">
                                <label className="block text-[10px] font-medium text-slate-500">
                                  Cant. ({unitLabel})
                                </label>
                                <button
                                  type="button"
                                  onClick={() => toggleHelpKey('ficha_mat_cant')}
                                  className="text-slate-400 hover:text-sky-700"
                                  title="¿Qué es Cantidad neta?"
                                >
                                  <HelpCircle className="w-3 h-3" />
                                </button>
                              </div>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={row.cantidadNeta}
                                onChange={(e) =>
                                  updateFichaMaterialRow(idx, 'cantidadNeta', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md bg-white focus:outline-none"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-2">
                              <div className="flex items-center justify-between mb-0.5">
                                <label className="block text-[10px] font-medium text-slate-500">
                                  Merma %
                                </label>
                                <button
                                  type="button"
                                  onClick={() => toggleHelpKey('ficha_mat_merma')}
                                  className="text-slate-400 hover:text-sky-700"
                                  title="¿Qué es Merma %?"
                                >
                                  <HelpCircle className="w-3 h-3" />
                                </button>
                              </div>
                              <input
                                type="number"
                                step="1"
                                min="0"
                                max="100"
                                value={row.porcentajeMerma}
                                onChange={(e) =>
                                  updateFichaMaterialRow(idx, 'porcentajeMerma', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-300 rounded-md bg-white focus:outline-none"
                              />
                            </div>

                            <div className="col-span-2 sm:col-span-2 text-right">
                              <div className="text-[10px] text-slate-500">Subtotal</div>
                              <div className="font-mono tabular-nums text-xs font-bold text-slate-900">
                                {formatUSD(lineCalc?.costoLineaUSD || 0)}
                              </div>
                            </div>

                            <div className="col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => removeFichaMaterialRow(idx)}
                                className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                                title="Quitar material"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Labor & CIF */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <FieldLabelHelp
                      helpKey="ficha_corte"
                      label="Pago Corte / pza (USD)"
                      openMap={openHelpMap}
                      onToggle={toggleHelpKey}
                    />
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={fichaPagoCorte}
                      onChange={(e) => setFichaPagoCorte(e.target.value)}
                      placeholder="0.50"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </div>
                  <div>
                    <FieldLabelHelp
                      helpKey="ficha_costura"
                      label="Pago Costura / pza (USD)"
                      openMap={openHelpMap}
                      onToggle={toggleHelpKey}
                    />
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={fichaPagoCostura}
                      onChange={(e) => setFichaPagoCostura(e.target.value)}
                      placeholder="1.00"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </div>
                  <div>
                    <FieldLabelHelp
                      helpKey="ficha_cif"
                      label="CIF / Indirecto (USD)"
                      openMap={openHelpMap}
                      onToggle={toggleHelpKey}
                    />
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={fichaCostoIndirecto}
                      onChange={(e) => setFichaCostoIndirecto(e.target.value)}
                      placeholder="0.25"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                    />
                  </div>
                </div>

                {/* Link to Store Inventory Product */}
                <div>
                  <FieldLabelHelp
                    helpKey="ficha_producto"
                    label="Vincular con Producto Terminado en Inventario (opcional)"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <select
                    value={fichaProductoId}
                    onChange={(e) => setFichaProductoId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="">
                      -- Sin vincular aún (puedes crearlo al fabricar lote) --
                    </option>
                    {sortedFinishedProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · Stock: {p.stock} · PVP: {formatUSD(p.salePrice)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabelHelp
                    helpKey="ficha_notas"
                    label="Notas de Confección (opcional)"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="text"
                    value={fichaNotas}
                    onChange={(e) => setFichaNotas(e.target.value)}
                    placeholder="Ej: Doble costura reforzada con vivo rojo"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              {/* Right Column: Live Breakdown % & Margin Price Calculator */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-900 text-white p-4">
                    <div className="text-[11px] text-slate-400">
                      Costo Unitario Total de Fabricación
                    </div>
                    <div className="mt-1 text-3xl font-bold font-mono tabular-nums">
                      {formatUSD(fichaModalPreview.breakdown.costoTotalCalculadoUSD)}
                    </div>
                    {bcvRate > 0 && (
                      <div className="mt-0.5 text-xs text-slate-300 font-mono tabular-nums">
                        {formatBs(fichaModalPreview.breakdown.costoTotalCalculadoUSD, bcvRate)} ·
                        Tasa Bs. {bcvRate.toFixed(2)}
                      </div>
                    )}
                  </div>

                  {/* Real-time Percentage Breakdown */}
                  <div className="p-4 space-y-3 bg-white">
                    <div className="text-xs font-semibold text-slate-700">
                      Desglose Porcentual del Costo
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                      <div
                        style={{ width: `${fichaModalPreview.breakdown.pctMateriales}%` }}
                        className="bg-slate-800 h-full"
                      />
                      <div
                        style={{ width: `${fichaModalPreview.breakdown.pctCorte}%` }}
                        className="bg-amber-500 h-full"
                      />
                      <div
                        style={{ width: `${fichaModalPreview.breakdown.pctCostura}%` }}
                        className="bg-sky-600 h-full"
                      />
                      <div
                        style={{ width: `${fichaModalPreview.breakdown.pctIndirecto}%` }}
                        className="bg-slate-400 h-full"
                      />
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Materia Prima (c/ merma)</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatUSD(fichaModalPreview.breakdown.costoMaterialesUSD)} ·{' '}
                          {fichaModalPreview.breakdown.pctMateriales}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Mano de Obra Corte</span>
                        <span className="font-mono tabular-nums font-semibold text-amber-700">
                          {formatUSD(fichaModalPreview.breakdown.pagoCorteUSD)} ·{' '}
                          {fichaModalPreview.breakdown.pctCorte}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Mano de Obra Costura</span>
                        <span className="font-mono tabular-nums font-semibold text-sky-700">
                          {formatUSD(fichaModalPreview.breakdown.pagoCosturaUSD)} ·{' '}
                          {fichaModalPreview.breakdown.pctCostura}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Costos Indirectos (CIF)</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-700">
                          {formatUSD(fichaModalPreview.breakdown.costoIndirectoUSD)} ·{' '}
                          {fichaModalPreview.breakdown.pctIndirecto}%
                        </span>
                      </div>
                    </div>

                    {/* Margin & Suggested Sale Price Calculator */}
                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-700">
                            Precio de Venta Sugerido
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleHelpKey('ficha_margen')}
                            aria-expanded={Boolean(openHelpMap['ficha_margen'])}
                            className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-medium transition-colors ${
                              openHelpMap['ficha_margen']
                                ? 'bg-sky-100 text-sky-800'
                                : 'text-slate-400 hover:text-sky-700 hover:bg-sky-50'
                            }`}
                            title="¿Cómo funciona el margen y precio sugerido?"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFichaAutoPriceFromMargin((v) => !v)}
                          className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline"
                        >
                          {fichaAutoPriceFromMargin ? 'Ingresar manual' : 'Calcular por margen'}
                        </button>
                      </div>

                      {openHelpMap['ficha_margen'] && (
                        <div className="p-2.5 rounded-lg bg-sky-50/80 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <p>{FIELD_HELP.ficha_margen.description}</p>
                            <p className="text-sky-900">
                              <strong className="font-semibold">Ejemplo:</strong>{' '}
                              {FIELD_HELP.ficha_margen.example}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleHelpKey('ficha_margen')}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {fichaAutoPriceFromMargin ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            {MARGIN_PRESETS.map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setFichaMargenPct(String(pct))}
                                className={`flex-1 py-1 rounded-md text-xs font-mono font-semibold border transition-colors ${
                                  parseFloat(fichaMargenPct) === pct
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {pct}%
                              </button>
                            ))}
                            <input
                              type="number"
                              min="1"
                              max="90"
                              step="1"
                              value={fichaMargenPct}
                              onChange={(e) => setFichaMargenPct(e.target.value)}
                              className="w-16 px-2 py-1 text-xs font-mono tabular-nums text-right border border-slate-300 rounded-md"
                              aria-label="Margen personalizado"
                            />
                          </div>
                        </div>
                      ) : (
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={fichaPrecioManual}
                          onChange={(e) => setFichaPrecioManual(e.target.value)}
                          placeholder="Precio de venta USD"
                          className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                        />
                      )}

                      <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
                        <div className="flex items-baseline justify-between">
                          <span className="text-xs font-medium text-emerald-900">
                            PVP Sugerido:
                          </span>
                          <span className="text-lg font-bold font-mono tabular-nums text-emerald-900">
                            {formatUSD(fichaModalPreview.activeSalePrice)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-emerald-800">
                          <span>
                            {bcvRate > 0
                              ? formatBs(fichaModalPreview.activeSalePrice, bcvRate)
                              : '—'}
                          </span>
                          <span>
                            Utilidad: {formatUSD(fichaModalPreview.netProfitUSD)} (
                            {fichaModalPreview.effectiveMarginPct}%)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsFichaModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    {editingFicha ? 'Guardar Cambios' : 'Guardar Ficha Técnica'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NUEVA ORDEN DE PRODUCCIÓN (LOTE) ==================== */}
      {isLoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[92vh] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Registrar Orden de Producción (Lote)
                </h3>
                <p className="text-xs text-slate-500">
                  Toca <strong>Ayuda (?)</strong> en cualquier casilla para ver qué debes llenar.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleHelpGroup(LOTE_HELP_KEYS)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    isHelpGroupOpen(LOTE_HELP_KEYS)
                      ? 'bg-sky-50 border-sky-300 text-sky-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {isHelpGroupOpen(LOTE_HELP_KEYS) ? 'Ocultar ayudas' : 'Ver todas las ayudas'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsLoteModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveLote} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <FieldLabelHelp
                    helpKey="lote_fecha"
                    label="Fecha *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="date"
                    required
                    value={loteFecha}
                    onChange={(e) => setLoteFecha(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
                <div className="sm:col-span-5">
                  <FieldLabelHelp
                    helpKey="lote_ficha"
                    label="Ficha Técnica / Modelo *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <select
                    required
                    value={loteFichaId}
                    onChange={(e) => handleLoteFichaChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-500"
                  >
                    <option value="">Seleccionar modelo...</option>
                    {fichasWithBreakdown.map(({ ficha, breakdown }) => (
                      <option key={ficha.id} value={ficha.id}>
                        {ficha.modeloMoto} ({formatUSD(breakdown.costoTotalCalculadoUSD)} c/u)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <FieldLabelHelp
                    helpKey="lote_cantidad"
                    label="Cantidad *"
                    openMap={openHelpMap}
                    onToggle={toggleHelpKey}
                  />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={loteCantidad}
                    onChange={(e) => setLoteCantidad(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>

              {/* Cutter & Sewer Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-slate-500" />
                      Cortador *
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('lote_cortador')}
                        aria-expanded={Boolean(openHelpMap['lote_cortador'])}
                        className={`inline-flex items-center rounded p-0.5 transition-colors ${
                          openHelpMap['lote_cortador']
                            ? 'bg-sky-100 text-sky-800'
                            : 'text-slate-400 hover:text-sky-700'
                        }`}
                        title="¿Qué llenar en Cortador?"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </span>
                    {selectedLotePreview && (
                      <span className="font-mono tabular-nums text-slate-700">
                        Destajo: {formatUSD(selectedLotePreview.totalCorteUSD)}
                      </span>
                    )}
                  </div>
                  {openHelpMap['lote_cortador'] && (
                    <div className="p-2 rounded-lg bg-sky-50/90 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
                      <span>{FIELD_HELP.lote_cortador.description}</span>
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('lote_cortador')}
                        className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {activeTechnicians.length > 0 && (
                    <select
                      value={loteCortadorId}
                      onChange={(e) => handleSelectCortador(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
                    >
                      <option value="">Elegir de técnicos o escribir abajo...</option>
                      {activeTechnicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    value={loteCortadorNombre}
                    onChange={(e) => {
                      setLoteCortadorNombre(e.target.value);
                      const match = activeTechnicians.find(
                        (t) => t.name.toLowerCase() === e.target.value.trim().toLowerCase()
                      );
                      setLoteCortadorId(match?.id || '');
                    }}
                    placeholder="Nombre de quien cortó el lote"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
                  />
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                      Costurero *
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('lote_costurero')}
                        aria-expanded={Boolean(openHelpMap['lote_costurero'])}
                        className={`inline-flex items-center rounded p-0.5 transition-colors ${
                          openHelpMap['lote_costurero']
                            ? 'bg-sky-100 text-sky-800'
                            : 'text-slate-400 hover:text-sky-700'
                        }`}
                        title="¿Qué llenar en Costurero?"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </span>
                    {selectedLotePreview && (
                      <span className="font-mono tabular-nums text-slate-700">
                        Destajo: {formatUSD(selectedLotePreview.totalCosturaUSD)}
                      </span>
                    )}
                  </div>
                  {openHelpMap['lote_costurero'] && (
                    <div className="p-2 rounded-lg bg-sky-50/90 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
                      <span>{FIELD_HELP.lote_costurero.description}</span>
                      <button
                        type="button"
                        onClick={() => toggleHelpKey('lote_costurero')}
                        className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {activeTechnicians.length > 0 && (
                    <select
                      value={loteCostureroId}
                      onChange={(e) => handleSelectCosturero(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
                    >
                      <option value="">Elegir de técnicos o escribir abajo...</option>
                      {activeTechnicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    required
                    value={loteCostureroNombre}
                    onChange={(e) => {
                      setLoteCostureroNombre(e.target.value);
                      const match = activeTechnicians.find(
                        (t) => t.name.toLowerCase() === e.target.value.trim().toLowerCase()
                      );
                      setLoteCostureroId(match?.id || '');
                    }}
                    placeholder="Nombre de quien cosió el lote"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Automatic Inventory & Commission Integrations */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">
                    Integración Automática con Inventario y Nómina
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleHelpKey('lote_integracion')}
                    aria-expanded={Boolean(openHelpMap['lote_integracion'])}
                    className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-medium transition-colors ${
                      openHelpMap['lote_integracion']
                        ? 'bg-sky-100 text-sky-800'
                        : 'text-slate-400 hover:text-sky-700 hover:bg-sky-50'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{openHelpMap['lote_integracion'] ? 'Ocultar' : 'Ayuda'}</span>
                  </button>
                </div>

                {openHelpMap['lote_integracion'] && (
                  <div className="p-2.5 rounded-lg bg-sky-50/90 border border-sky-200 text-[11px] leading-relaxed text-slate-700 flex items-start justify-between gap-2">
                    <span>{FIELD_HELP.lote_integracion.description}</span>
                    <button
                      type="button"
                      onClick={() => toggleHelpKey('lote_integracion')}
                      className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={loteDescontarMP}
                    onChange={(e) => setLoteDescontarMP(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span className="flex items-center gap-1.5">
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-slate-500" />
                    Descontar automáticamente semicuero, hilo y demás insumos de Materia Prima
                  </span>
                </label>

                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={loteSumarProductos}
                      onChange={(e) => setLoteSumarProductos(e.target.checked)}
                      className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span className="flex items-center gap-1.5">
                      <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-600" />
                      Sumar <strong>+{Math.max(1, parseInt(loteCantidad, 10) || 0)} forros</strong>{' '}
                      terminados al Inventario de Productos para la venta
                    </span>
                  </label>

                  {loteSumarProductos && (
                    <div className="pl-6">
                      <select
                        value={loteProductoId}
                        onChange={(e) => setLoteProductoId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none"
                      >
                        <option value="__AUTO_CREATE__">
                          + Crear producto automáticamente en Inventario (Tapicería)
                        </option>
                        {sortedFinishedProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            Sumar a: {p.name} (Stock actual: {p.stock})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={loteSyncCommissions}
                    onChange={(e) => setLoteSyncCommissions(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>
                    Registrar pagos de corte y costura en <strong>Comisiones de Taller</strong>
                  </span>
                </label>
              </div>

              {/* Explosión de Materiales & Stock Check */}
              {selectedLotePreview && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>
                      Explosión de Materia Prima ({selectedLotePreview.qty} unidades)
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Materiales: {formatUSD(selectedLotePreview.totalMaterialesUSD)}
                    </span>
                  </div>

                  {loteDescontarMP && selectedLotePreview.hasInsufficientStock && (
                    <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                      <span>
                        Algunos insumos tienen stock menor al consumo del lote (quedarán en 0 al
                        descontar).
                      </span>
                    </div>
                  )}

                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-white border-b border-slate-100 text-[10px] uppercase text-slate-400">
                        <th className="py-1.5 px-3.5 text-left">Insumo</th>
                        <th className="py-1.5 px-3.5 text-right">Consumo Lote</th>
                        <th className="py-1.5 px-3.5 text-right">Stock Actual → Queda</th>
                        <th className="py-1.5 px-3.5 text-right">Costo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedLotePreview.materialesLote.map((mat, idx) => (
                        <tr key={`lote-mat-${idx}`}>
                          <td className="py-2 px-3.5 font-medium text-slate-800">
                            {mat.insumoNombre}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums text-slate-700">
                            {formatQty(mat.cantidadBrutaTotal)} {mat.consumoUnitLabel}
                          </td>
                          <td
                            className={`py-2 px-3.5 text-right font-mono tabular-nums ${
                              mat.insuficiente ? 'text-amber-700 font-semibold' : 'text-slate-600'
                            }`}
                          >
                            {formatQty(mat.stockActual)} → {formatQty(Math.max(0, mat.stockRestante))}{' '}
                            {mat.consumoUnitLabel}
                          </td>
                          <td className="py-2 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatUSD(mat.costoTotalUSD)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="px-3.5 py-3 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="text-xs text-slate-300">
                      Corte:{' '}
                      <span className="font-mono tabular-nums text-white font-semibold">
                        {formatUSD(selectedLotePreview.totalCorteUSD)}
                      </span>{' '}
                      · Costura:{' '}
                      <span className="font-mono tabular-nums text-white font-semibold">
                        {formatUSD(selectedLotePreview.totalCosturaUSD)}
                      </span>{' '}
                      · CIF:{' '}
                      <span className="font-mono tabular-nums text-white font-semibold">
                        {formatUSD(selectedLotePreview.totalIndirectoUSD)}
                      </span>
                    </div>
                    <div className="text-left sm:text-right">
                      <div className="text-[10px] uppercase tracking-wide text-slate-400">
                        Costo Total del Lote
                      </div>
                      <div className="text-xl font-bold font-mono tabular-nums">
                        {formatUSD(selectedLotePreview.costoTotalLoteUSD)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <FieldLabelHelp
                  helpKey="lote_notas"
                  label="Observaciones del lote (opcional)"
                  openMap={openHelpMap}
                  onToggle={toggleHelpKey}
                />
                <input
                  type="text"
                  value={loteNotas}
                  onChange={(e) => setLoteNotas(e.target.value)}
                  placeholder="Ej: Lote para reposición de mostrador"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsLoteModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  Confirmar Lote de Producción
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: VER DETALLE DE LOTE ==================== */}
      {viewingLote && (() => {
        const ficha = fichasForros.find((f) => f.id === viewingLote.fichaForroId);
        const breakdown = ficha ? calculateFichaForroBreakdown(ficha, insumosForros) : null;
        const loteCode = `LOTE-${viewingLote.id.slice(-6).toUpperCase()}`;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-mono text-xs text-slate-500">{loteCode}</div>
                  <h3 className="text-base font-bold text-slate-900">
                    {viewingLote.modeloMotoSnapshot || ficha?.modeloMoto || 'Lote de Producción'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingLote(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Fecha</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900">
                      {viewingLote.fecha}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Cantidad Fabricada</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900">
                      {viewingLote.cantidadFabricada} forros
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Cortador</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {viewingLote.cortadorNombre}
                    </div>
                    {typeof viewingLote.pagoCorteTotalUSD === 'number' && (
                      <div className="font-mono text-slate-500">
                        {formatUSD(viewingLote.pagoCorteTotalUSD)}
                      </div>
                    )}
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-slate-500">Costurero</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {viewingLote.costureroNombre}
                    </div>
                    {typeof viewingLote.pagoCosturaTotalUSD === 'number' && (
                      <div className="font-mono text-slate-500">
                        {formatUSD(viewingLote.pagoCosturaTotalUSD)}
                      </div>
                    )}
                  </div>
                </div>

                {viewingLote.inventarioProductosSumado && (
                  <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    Se sumaron <strong>+{viewingLote.cantidadFabricada} unidades</strong> al
                    inventario de tienda
                    {viewingLote.productoNombreSnapshot
                      ? ` (${viewingLote.productoNombreSnapshot})`
                      : ''}
                    .
                  </div>
                )}

                {(viewingLote.insumosDescontados?.length || breakdown?.lines.length) ? (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      {viewingLote.materiaPrimaDescontada
                        ? 'Materia prima descontada del inventario'
                        : `Consumo estimado (${viewingLote.cantidadFabricada} und)`}
                    </div>
                    <div className="divide-y divide-slate-100 text-xs">
                      {viewingLote.insumosDescontados && viewingLote.insumosDescontados.length > 0
                        ? viewingLote.insumosDescontados.map((item, i) => (
                            <div key={i} className="px-3 py-2 flex items-center justify-between">
                              <span className="text-slate-800">{item.nombre}</span>
                              <span className="font-mono tabular-nums text-slate-700">
                                -{formatQty(item.cantidadDescontada)} {item.unidadConsumo}
                              </span>
                            </div>
                          ))
                        : breakdown?.lines.map((line, i) => (
                            <div key={i} className="px-3 py-2 flex items-center justify-between">
                              <span className="text-slate-800">{line.insumoNombre}</span>
                              <span className="font-mono tabular-nums text-slate-700">
                                {formatQty(line.cantidadBruta * viewingLote.cantidadFabricada)}{' '}
                                {line.consumoUnitLabel}
                              </span>
                            </div>
                          ))}
                    </div>
                  </div>
                ) : null}

                {viewingLote.notas && (
                  <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <strong>Notas:</strong> {viewingLote.notas}
                  </div>
                )}

                <div className="p-3.5 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                  <span className="text-xs text-slate-300">Costo Total del Lote</span>
                  <div className="text-right">
                    <div className="text-lg font-bold font-mono tabular-nums">
                      {formatUSD(viewingLote.costoTotalLoteUSD)}
                    </div>
                    {bcvRate > 0 && (
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {formatBs(viewingLote.costoTotalLoteUSD, bcvRate)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== MODAL: CONFIRMACIÓN DE ELIMINACIÓN ==================== */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Confirmar eliminación</h4>
                <p className="mt-1 text-xs text-slate-600">
                  ¿Deseas eliminar <strong>{deleteConfirm.label}</strong>?
                </p>
                {deleteConfirm.warning && (
                  <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    {deleteConfirm.warning}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: VISTA AMPLIADA DE FOTO DE INSUMO ==================== */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 truncate">{previewPhoto.title}</h4>
                {previewPhoto.subtitle && (
                  <p className="text-xs text-slate-500 truncate">{previewPhoto.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                aria-label="Cerrar vista ampliada"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-hidden p-2">
              <ResilientInsumoPhoto
                url={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-h-[70vh] w-auto max-w-full object-contain rounded-lg"
                fallbackSize={1200}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
