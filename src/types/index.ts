export type UserRole = 'ADMIN' | 'EMPLEADO' | 'CLIENTE';

export type AdminModuleId =
  | 'admin_dashboard'
  | 'admin_tareas'
  | 'admin_pos'
  | 'admin_ventas'
  | 'admin_cuentas_cobrar'
  | 'admin_compras'
  | 'admin_gastos'
  | 'admin_tesoreria'
  | 'admin_rentabilidad'
  | 'admin_inventario'
  | 'admin_mayorista'
  | 'admin_taller'
  | 'admin_tapiceria'
  | 'admin_comisiones'
  | 'admin_pedidos'
  | 'admin_clientes'
  | 'admin_ajustes'
  | 'admin_usuarios';

export interface AdminModuleCatalogItem {
  id: AdminModuleId;
  label: string;
  description: string;
  adminOnly?: boolean;
}

export const ADMIN_MODULES_CATALOG: AdminModuleCatalogItem[] = [
  { id: 'admin_dashboard', label: 'Panel Principal', description: 'Resumen diario e indicadores generales' },
  { id: 'admin_tareas', label: 'Tareas Pendientes', description: 'Ver y completar tareas asignadas y recordatorios' },
  { id: 'admin_pos', label: 'Punto de Venta (POS)', description: 'Registrar ventas de contado, mixto, crédito y cuentas abiertas' },
  { id: 'admin_ventas', label: 'Registro de Ventas', description: 'Consultar facturas, abonos y comprobantes' },
  { id: 'admin_cuentas_cobrar', label: 'Cuentas por Cobrar', description: 'Gestionar créditos, apartados y cobranzas' },
  { id: 'admin_pedidos', label: 'Pedidos Online', description: 'Alistar y despachar pedidos de la tienda online' },
  { id: 'admin_clientes', label: 'Clientes y Motos', description: 'Consultar y registrar clientes y motocicletas' },
  { id: 'admin_inventario', label: 'Inventario', description: 'Ver y actualizar repuestos, precios y stock' },
  { id: 'admin_mayorista', label: 'Precios al Mayor', description: 'Configurar descuentos por volumen' },
  { id: 'admin_taller', label: 'Taller de Mecánica', description: 'Recibir motocicletas y gestionar órdenes de reparación mecánica' },
  { id: 'admin_tapiceria', label: 'Tapicería de Asientos', description: 'Recibir asientos de motos, fotos Antes/Después y órdenes de tapizado' },
  { id: 'admin_comisiones', label: 'Comisiones de Taller', description: 'Revisar trabajos y comisiones de técnicos' },
  { id: 'admin_compras', label: 'Compras y Proveedores', description: 'Registrar compras de mercancía y proveedores' },
  { id: 'admin_gastos', label: 'Gastos Operativos', description: 'Registrar egresos y gastos diarios' },
  { id: 'admin_tesoreria', label: 'Tesorería y Cuentas', description: 'Saldos bancarios, movimientos y deudas' },
  { id: 'admin_rentabilidad', label: 'Rentabilidad y Mejora', description: 'Reporte integral de utilidades, flujo de dinero y optimizador (Solo Administrador)', adminOnly: true },
  { id: 'admin_ajustes', label: 'Configuración', description: 'Datos fiscales, tasa BCV y respaldo' },
  { id: 'admin_usuarios', label: 'Equipo y Reportes', description: 'Crear usuarios, asistencia y evaluación (Solo Administrador)', adminOnly: true },
];

export interface StaffRolePreset {
  id: string;
  label: string;
  defaultPosition: string;
  modules: AdminModuleId[];
}

export const STAFF_ROLE_PRESETS: StaffRolePreset[] = [
  {
    id: 'vendedor_caja',
    label: 'Vendedor / Caja',
    defaultPosition: 'Vendedor',
    modules: ['admin_pos', 'admin_ventas', 'admin_cuentas_cobrar', 'admin_pedidos', 'admin_clientes', 'admin_inventario', 'admin_tareas'],
  },
  {
    id: 'taller_mecanico',
    label: 'Mecánico de Taller',
    defaultPosition: 'Mecánico',
    modules: ['admin_taller', 'admin_tareas', 'admin_inventario', 'admin_clientes'],
  },
  {
    id: 'taller_tapiceria',
    label: 'Tapicero de Asientos',
    defaultPosition: 'Tapicero',
    modules: ['admin_tapiceria', 'admin_tareas', 'admin_clientes'],
  },
  {
    id: 'almacen_despacho',
    label: 'Almacén / Despacho',
    defaultPosition: 'Encargado de Almacén',
    modules: ['admin_inventario', 'admin_pedidos', 'admin_compras', 'admin_tareas'],
  },
  {
    id: 'encargado_general',
    label: 'Encargado General',
    defaultPosition: 'Encargado',
    modules: [
      'admin_dashboard',
      'admin_tareas',
      'admin_pos',
      'admin_ventas',
      'admin_cuentas_cobrar',
      'admin_pedidos',
      'admin_clientes',
      'admin_inventario',
      'admin_mayorista',
      'admin_taller',
      'admin_tapiceria',
      'admin_comisiones',
      'admin_compras',
      'admin_gastos',
    ],
  },
];

export interface AppUser {
  id: string;
  name: string;
  username?: string; // Usuario corto para iniciar sesión (ej. carlos.vendedor)
  documentId: string; // Cédula (V- / E-)
  phone: string; // WhatsApp / Móvil
  email?: string;
  role: UserRole;
  position?: string; // Cargo en la empresa (Vendedor, Cajero, Mecánico, Tapicero, etc.)
  active?: boolean; // Si está desactivado no puede iniciar sesión
  allowedModules?: AdminModuleId[]; // Áreas del sistema habilitadas para rol EMPLEADO
  scheduledStartTime?: string; // Hora de entrada esperada HH:mm (ej. "08:00")
  scheduledEndTime?: string; // Hora de salida esperada HH:mm (ej. "18:00")
  lateToleranceMinutes?: number; // Minutos de tolerancia antes de marcar tardanza (default 10)
  monthlySalaryUSD?: number; // Sueldo mensual acordado en USD (ej. 200)
  weeklySalaryUSD?: number; // Sueldo semanal base opcional en USD (default: monthlySalaryUSD / 4)
  workHoursPerMonth?: number; // Horas mensuales base para valor/hora (default: 240 -> 200/240 = $0.83/h)
  monthlySalesGoalUSD?: number; // Meta mensual de ventas en USD (opcional para evaluación)
  linkedTechnicianId?: string; // Enlace opcional con ficha de técnico de taller
  notes?: string; // Observaciones internas de RRHH / evaluación
  lastLoginAt?: string; // Último inicio de sesión ISO
  createdAt: string;
  updatedAt?: string;
  hasCustomPassword?: boolean;
  passwordUpdatedAt?: string;
  passwordHash?: string;
}

export type DefaultProductCategory =
  | 'Frenos'
  | 'Motor'
  | 'Transmisión'
  | 'Suspensión'
  | 'Eléctrico'
  | 'Llantas'
  | 'Tapicería'
  | 'Accesorios'
  | 'Lubricantes';

export const DEFAULT_PRODUCT_CATEGORIES: DefaultProductCategory[] = [
  'Accesorios',
  'Eléctrico',
  'Frenos',
  'Llantas',
  'Lubricantes',
  'Motor',
  'Suspensión',
  'Tapicería',
  'Transmisión',
];

export type ProductCategory = DefaultProductCategory | (string & {});

/**
 * Sorts product categories strictly alphabetically (A–Z) using Spanish locale
 * rules so accents, uppercase/lowercase, and numbers order naturally everywhere.
 */
export function sortProductCategoriesAlphabetically(
  list: ReadonlyArray<string>
): ProductCategory[] {
  return [...list].sort((a, b) =>
    a.trim().localeCompare(b.trim(), 'es', { sensitivity: 'base', numeric: true })
  );
}

export function normalizeProductCategories(
  categoriesList?: Array<string | undefined | null>,
  fallbackPrimary?: string | null
): ProductCategory[] {
  const result: ProductCategory[] = [];
  const seenLower = new Set<string>();

  const pushClean = (raw?: string | null) => {
    const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (seenLower.has(key)) return;
    seenLower.add(key);
    result.push(cleaned);
  };

  if (Array.isArray(categoriesList)) {
    categoriesList.forEach(pushClean);
  }
  if (result.length === 0 && fallbackPrimary) {
    pushClean(fallbackPrimary);
  }
  return result;
}

export function getProductCategories(
  product?: Pick<Product, 'category' | 'categories'> | null
): ProductCategory[] {
  if (!product) return [];
  const hasExplicitList = Array.isArray(product.categories) && product.categories.length > 0;
  const resolved = normalizeProductCategories(
    hasExplicitList ? product.categories : [product.category],
    product.category
  );
  return resolved.length > 0 ? resolved : ['Accesorios'];
}

export function doesProductMatchCategory(
  product: Pick<Product, 'category' | 'categories'>,
  targetCategory: string
): boolean {
  const targetNorm = (targetCategory || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!targetNorm) return false;
  if (targetNorm === 'all') return true;
  return getProductCategories(product).some(
    (c) => c.trim().replace(/\s+/g, ' ').toLowerCase() === targetNorm
  );
}

export const DEFAULT_MOTORCYCLE_MODEL_CATEGORIES: string[] = [
  'DR650',
  'DT Bera',
  'GR250',
  'Honda Falcon 400',
  'Honda Rebel 250 / King / Keen',
  'Kavak 150 Bera',
  'KLR',
  'Lechuza',
  'MD Gavilán / Halcón (CBF150)',
  'Supershadow 250 / Virago XV250',
  'UM DSR',
];

export const DEFAULT_VARIANT_SIZE_LABEL = 'Medida / Talla';

export type ProductCostOrigin = 'DIVISAS' | 'BS_BCV';

export const DEFAULT_PRODUCTION_TIME_LABEL = '12 a 24 horas';
export const DEFAULT_PRODUCTION_TIME_NOTE =
  'Fabricación bajo pedido: tiempo estimado de 12 a 24 horas (sujeto a posibles retrasos por cortes de energía eléctrica).';

export interface ProductUnitOfMeasureOption {
  id: string;
  label: string;
  shortLabel: string;
  pluralShort: string;
  priceSuffix: string;
  customerLabel: string;
  quickPreset?: boolean;
}

export const PRODUCT_UNIT_OF_MEASURE_OPTIONS: ProductUnitOfMeasureOption[] = [
  { id: 'UNIDAD', label: 'Unidad', shortLabel: 'und', pluralShort: 'uds', priceSuffix: '/ und', customerLabel: 'Por unidad', quickPreset: true },
  { id: 'PAR', label: 'Par', shortLabel: 'par', pluralShort: 'pares', priceSuffix: '/ par', customerLabel: 'Por par', quickPreset: true },
  { id: 'JUEGO', label: 'Juego / Kit', shortLabel: 'jgo', pluralShort: 'jgos', priceSuffix: '/ juego', customerLabel: 'Por juego / kit', quickPreset: true },
  { id: 'CENTIMETRO', label: 'Centímetro (cm)', shortLabel: 'cm', pluralShort: 'cm', priceSuffix: '/ cm', customerLabel: 'Por centímetro (cm)', quickPreset: true },
  { id: 'METRO', label: 'Metro (m)', shortLabel: 'm', pluralShort: 'm', priceSuffix: '/ metro', customerLabel: 'Por metro (m)', quickPreset: true },
  { id: 'GRAMO', label: 'Gramo (g)', shortLabel: 'g', pluralShort: 'g', priceSuffix: '/ gramo', customerLabel: 'Por gramo (g)', quickPreset: true },
  { id: 'KILOGRAMO', label: 'Kilogramo (kg)', shortLabel: 'kg', pluralShort: 'kg', priceSuffix: '/ kg', customerLabel: 'Por kilogramo (kg)', quickPreset: true },
  { id: 'LITRO', label: 'Litro (L)', shortLabel: 'L', pluralShort: 'L', priceSuffix: '/ litro', customerLabel: 'Por litro (L)', quickPreset: true },
  { id: 'MILILITRO', label: 'Mililitro (ml)', shortLabel: 'ml', pluralShort: 'ml', priceSuffix: '/ ml', customerLabel: 'Por mililitro (ml)' },
  { id: 'GALON', label: 'Galón (gal)', shortLabel: 'gal', pluralShort: 'gal', priceSuffix: '/ galón', customerLabel: 'Por galón' },
  { id: 'ROLLO', label: 'Rollo', shortLabel: 'rollo', pluralShort: 'rollos', priceSuffix: '/ rollo', customerLabel: 'Por rollo' },
  { id: 'CAJA', label: 'Caja', shortLabel: 'caja', pluralShort: 'cajas', priceSuffix: '/ caja', customerLabel: 'Por caja' },
  { id: 'PAQUETE', label: 'Paquete', shortLabel: 'paq', pluralShort: 'paqs', priceSuffix: '/ paquete', customerLabel: 'Por paquete' },
  { id: 'LAMINA', label: 'Lámina / Pliego', shortLabel: 'lám', pluralShort: 'láms', priceSuffix: '/ lámina', customerLabel: 'Por lámina / pliego' },
];

export interface ProductUnitInfo {
  id: string;
  label: string;
  shortLabel: string;
  pluralShort: string;
  priceSuffix: string;
  customerLabel: string;
  isDefaultUnit: boolean;
}

export function isPresetUnitOfMeasure(unit?: string | null): boolean {
  const normalized = (unit || '').trim().toUpperCase();
  if (!normalized) return true;
  return PRODUCT_UNIT_OF_MEASURE_OPTIONS.some((opt) => opt.id === normalized);
}

export function getProductUnitInfo(
  productOrUnit?: Pick<Product, 'unitOfMeasure'> | string | null
): ProductUnitInfo {
  const raw =
    typeof productOrUnit === 'string'
      ? productOrUnit
      : productOrUnit?.unitOfMeasure;
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    const def = PRODUCT_UNIT_OF_MEASURE_OPTIONS[0];
    return { ...def, isDefaultUnit: true };
  }
  const upper = trimmed.toUpperCase();
  const preset = PRODUCT_UNIT_OF_MEASURE_OPTIONS.find(
    (opt) => opt.id === upper || opt.label.toUpperCase() === upper
  );
  if (preset) {
    return {
      ...preset,
      isDefaultUnit: preset.id === 'UNIDAD',
    };
  }
  const cleanCustom = trimmed.slice(0, 32);
  const lowerCustom = cleanCustom.toLowerCase();
  return {
    id: cleanCustom,
    label: cleanCustom,
    shortLabel: cleanCustom,
    pluralShort: cleanCustom,
    priceSuffix: `/ ${lowerCustom}`,
    customerLabel: `Por ${lowerCustom}`,
    isDefaultUnit: false,
  };
}

export type ProductWeightUnit = 'g' | 'kg';

export function formatProductWeight(
  product?: Pick<Product, 'weight' | 'weightUnit'> | null,
  quantity: number = 1
): string | null {
  if (!product) return null;
  const rawWeight = Number(product.weight);
  if (!Number.isFinite(rawWeight) || rawWeight <= 0) return null;
  const safeQty = Math.max(1, Number(quantity) || 1);
  const unit: ProductWeightUnit = product.weightUnit === 'g' ? 'g' : 'kg';
  const total = rawWeight * safeQty;
  if (unit === 'g' && safeQty > 1 && total >= 1000) {
    const kgVal = Number((total / 1000).toFixed(2));
    return `${kgVal.toLocaleString('es-VE', { maximumFractionDigits: 2 })} kg`;
  }
  const rounded = unit === 'g' ? Number(total.toFixed(1)) : Number(total.toFixed(3));
  return `${rounded.toLocaleString('es-VE', { maximumFractionDigits: unit === 'g' ? 1 : 3 })} ${unit}`;
}

export function formatPublicStockValue(stock: number): string {
  const num = Number(stock) || 0;
  if (num > 5) return 'Más de 5';
  return String(Math.max(0, num));
}

export interface ProductVariant {
  id: string;
  size?: string; // Talla / Medida (ej. STD, 0.25, S, M, L, XL, 38, 40)
  color?: string; // Nombre del color (ej. Negro, Rojo, Azul)
  colorHex?: string; // Código HEX opcional para swatch visual
  customLabel?: string; // Atributo opcional (ej. Material, Acabado, Diseño)
  sku?: string; // SKU específico de esta variante
  barcode?: string; // Código de barra específico de esta variante (EAN / UPC)
  stock: number; // Existencia individual de esta variante
  costPrice?: number; // Costo en Divisas ($ USD) propio de esta variante
  salePrice?: number; // Precio de venta comercial USD-BCV propio de esta variante
  salePriceRefUSD?: number; // SOLO ADMIN: Precio de venta de referencia en Divisas de esta variante
  invoiceDate?: string; // Fecha de factura / ingreso propia de esta variante (YYYY-MM-DD)
  supplierId?: string; // ID del proveedor asignado a esta variante
  supplierCode?: string; // Código del proveedor de esta variante (ej: PROV-009)
  imageUrl?: string; // Foto opcional específica de esta variante
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  categories?: ProductCategory[]; // Múltiples categorías asignadas al artículo (la primera coincide con `category`)
  description: string;
  costPrice: number; // Costo base en USD (nominal BCV si origen es BS_BCV, o directo en divisas si DIVISAS)
  costCurrencyOrigin?: ProductCostOrigin; // 'DIVISAS' (USD/USDT) | 'BS_BCV' (cotizado en Bs a tasa BCV)
  costPriceBs?: number; // Costo registrado en Bs (cuando origen es BS_BCV) o equivalente en Bs
  referenceCostUSD?: number; // Costo de referencia en divisas ajustado por brecha BCV/USDT (Solo Admin)
  salePrice: number; // Precio comercial USD-BCV (precio_venta_bs_bcv / tasa_bcv) usado en tienda y facturación
  salePriceRefUSD?: number; // SOLO ADMIN: Precio de venta de referencia en divisas (nunca visible en tienda ni facturas)
  salePriceBsBcv?: number; // Precio de venta comercial en Bs a tasa BCV (sincronizado con tasa_bcv)
  targetProfitPct?: number; // SOLO ADMIN: % de utilidad objetivo guardado para referencia interna
  unitOfMeasure?: string; // Unidad de medida de venta (UNIDAD, METRO, CENTIMETRO, GRAMO, KILOGRAMO, LITRO, PAR, JUEGO, o personalizada)
  tracksInventory?: boolean; // true/undefined = usa control de stock físico; false = sin inventario (fabricación bajo pedido)
  productionTimeLabel?: string; // Ej. "12 a 24 horas" (visible en tienda cuando tracksInventory === false)
  productionTimeNote?: string; // Aviso al cliente sobre tiempo de fabricación y posibles retrasos por cortes de luz
  stock: number;
  minStock: number;
  brand: string;
  compatibility: string; // e.g., "Yamaha NMAX, BWS 125, Pulsar NS200, Universal"
  modelCategories?: string[]; // Categorías de modelos de motos especializados para filtro en tienda online
  imageUrl: string;
  imageUrls?: string[]; // Galería de múltiples fotos del repuesto (la primera coincide con imageUrl)
  barcode?: string; // Código de barra / EAN / UPC
  warehouseLocation?: string; // Ubicación física en almacén (ej. Estante A-3, Pasillo 2)
  invoiceDate?: string; // Fecha de factura de compra YYYY-MM-DD (usada en etiqueta térmica DD/MM/AA)
  supplierId?: string; // ID del proveedor asignado al repuesto
  supplierCode?: string; // Código del proveedor del repuesto (ej: PROV-009)
  weight?: number; // Peso del artículo (valor numérico positivo)
  weightUnit?: ProductWeightUnit; // Unidad de peso ('kg' | 'g')
  featured?: boolean;
  wholesaleTiers?: WholesaleDiscountTier[]; // Escalas de precio al mayor específicas de este repuesto (cantidad -> % descuento)
  hasVariants?: boolean; // true cuando el artículo usa variantes (tallas, colores, etc.)
  variantSizeLabel?: string; // Etiqueta editable para el campo "Medida / Talla" (ej. Dientes, Voltaje, Largo, Modelo)
  variants?: ProductVariant[]; // Variantes específicas de este artículo
}

export function productTracksInventory(
  product?: Pick<Product, 'tracksInventory'> | null
): boolean {
  return product?.tracksInventory !== false;
}

export interface CustomerMotorcycle {
  id: string;
  plate: string; // Placa venezolana (normalizada en mayúsculas, ej: AE8C90G)
  brand: string; // e.g. Bera, Empire Keeway, Yamaha, Bajaj, Honda, Suzuki
  model: string; // e.g. SBR 150, Horse, Arsen, Outlook, FZ, TX 200
  year?: number;
  color: string;
  mileage?: number; // Último kilometraje registrado
  serialChassis?: string; // Serial de chasis / carrocería (opcional)
  serialEngine?: string; // Serial de motor (opcional)
  notes?: string; // Observaciones técnicas permanentes de la moto
  createdAt: string;
  updatedAt: string;
}

export function normalizeMotorcyclePlate(plate?: string): string {
  return String(plate || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

const PLACEHOLDER_MOTORCYCLE_PLATES = new Set([
  '',
  'ASIENTO',
  'RAPIDA',
  'NA',
  'SINPLACA',
  'SIN',
  'NONE',
]);

export function isRealMotorcyclePlate(plate?: string): boolean {
  const norm = normalizeMotorcyclePlate(plate);
  return norm.length >= 3 && !PLACEHOLDER_MOTORCYCLE_PLATES.has(norm);
}

export interface Customer {
  id: string;
  name: string;
  phone: string; // Used for WhatsApp notifications & portal lookup (e.g. 0414-1234567)
  email?: string;
  documentId?: string; // Cédula (V- / E-) o RIF (J-)
  state?: string; // Estado de Venezuela
  city?: string; // Ciudad de Venezuela
  address?: string;
  motorcycles?: CustomerMotorcycle[]; // Motocicletas registradas de este cliente
  createdAt: string;
  notes?: string;
}

export interface Motorcycle {
  plate: string; // Placa venezolana (ej: AB1C23D o AE8C90G)
  brand: string; // e.g. Yamaha, Bajaj, Honda, Suzuki, Empire Keeway, Bera, Ava
  model: string; // e.g. Bera SBR, Empire Horse, Arsen, Outlook, FZ, TX 200
  year?: number;
  color: string;
  mileage: number; // Kilometraje
  serialChassis?: string;
  serialEngine?: string;
}

export interface SaleItem {
  productId?: string;
  variantId?: string;
  variantLabel?: string;
  sku?: string;
  name: string;
  category?: string;
  unitOfMeasure?: string;
  quantity: number;
  unitPrice: number; // In USD ($) — precio unitario efectivo aplicado (incluye descuento al mayor si aplica)
  originalUnitPrice?: number; // Precio unitario regular antes del descuento al mayor
  wholesaleDiscountPct?: number; // % de descuento al mayor aplicado en tienda online
  wholesaleRuleLabel?: string; // Nombre del filtro/regla que otorgó el descuento al mayor
  total: number; // In USD ($)
  isService?: boolean;
  isMadeToOrder?: boolean;
  productionTimeLabel?: string;
  productionTimeNote?: string;
  imageUrl?: string;
}

export interface WholesaleDiscountTier {
  id: string;
  minQty: number; // Cantidad mínima de unidades de este repuesto (ej. 3, 6, 12)
  discountPct: number; // Porcentaje de descuento sobre el precio detal (0.5 - 90)
}

export type PaymentMethod = 
  | 'Pago Móvil'
  | 'Efectivo Bs'
  | 'Dólares Efectivo (USD)'
  | 'Transferencia Bancaria Bs'
  | 'Punto de Venta (Bs)'
  | 'Binance Pay (USDT)';

export type SalePaymentType = 'CONTADO' | 'CREDITO' | 'APARTADO' | 'MERCADOLIBRE' | 'MIXTO';
export type MercadoLibreDeliveryType = 'ENVIO' | 'RETIRO_TIENDA';
export type MercadoLibreShippingCourier = 'Zoom' | 'MRW' | 'Tealca' | 'Domesa';
export type MercadoLibreDeliveryStatus =
  | 'EN_ESPERA_AGENCIA'
  | 'ENTREGADO_AGENCIA'
  | 'ENTREGADO_CLIENTE';
export type SaleCreditStatus = 'PENDIENTE' | 'PAGADO' | 'ANULADO';

export type PagoMovilAccountOption = 'BANESCO_PERSONAL' | 'PROVINCIAL' | 'BANESCO_SMCC';

export type SaleSplitCondition = 'CONTADO' | 'CREDITO';

export interface SalePaymentSplit {
  id: string;
  splitType?: SaleSplitCondition; // 'CONTADO' (default, ingresa a Tesorería) o 'CREDITO' (genera Cuenta por Cobrar)
  paymentMethod: PaymentMethod;
  amountUSD: number;
  amountBs: number;
  pagoMovilAccount?: PagoMovilAccountOption;
  treasuryAccountId?: string;
  treasuryAccountName?: string;
  treasuryMovementId?: string;
  reference?: string;
}

export function isSaleWithCredit(
  sale: Pick<Sale, 'paymentType' | 'paymentSplits' | 'creditStatus'> | null | undefined
): boolean {
  if (!sale) return false;
  if (sale.paymentType === 'CREDITO' || sale.paymentType === 'APARTADO') return true;
  if (sale.paymentType === 'MIXTO') {
    if (
      Array.isArray(sale.paymentSplits) &&
      sale.paymentSplits.some(
        (sp) => sp.splitType === 'CREDITO' && (Number(sp.amountUSD) || 0) > 0
      )
    ) {
      return true;
    }
    if (sale.creditStatus === 'PENDIENTE') return true;
  }
  return false;
}

export type PaymentCurrencyMode = 'BS' | 'USD';

export interface CreditPaymentRecord {
  id: string;
  date: string; // ISO string
  amountUSD: number;
  amountBs: number;
  currencyMode?: PaymentCurrencyMode; // Moneda en la que se recibió el abono ('BS' o 'USD')
  bcvRate?: number; // Tasa BCV aplicada al registrar este abono
  paymentMethod: PaymentMethod;
  pagoMovilAccount?: PagoMovilAccountOption;
  treasuryAccountId?: string;
  treasuryAccountName?: string;
  treasuryMovementId?: string;
  reference?: string;
  notes?: string;
}

export interface CustomerGeneralPaymentAllocation {
  sale: Sale;
  invoiceNumber: string;
  createdAt: string;
  previousPendingUSD: number;
  appliedUSD: number;
  appliedBs: number;
  remainingAfterUSD: number;
  paidInFull: boolean;
  paymentRecord: CreditPaymentRecord;
}

export interface CustomerGeneralPaymentResult {
  customerName: string;
  customerPhone: string;
  totalAppliedUSD: number;
  totalAppliedBs: number;
  currencyMode: PaymentCurrencyMode;
  paymentMethod: PaymentMethod;
  bcvRate: number;
  reference?: string;
  notes?: string;
  date: string;
  allocations: CustomerGeneralPaymentAllocation[];
  paidFullCount: number;
  partialCount: number;
  totalCustomerDebtBeforeUSD: number;
  totalCustomerDebtAfterUSD: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string; // e.g., FACT-2026-0012
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerDocument?: string;
  items: SaleItem[];
  subtotal: number; // in USD
  discount: number; // in USD
  tax: number; // in USD
  total: number; // in USD
  bcvRate: number; // Tasa oficial BCV aplicada (Bs. / USD)
  subtotalBs: number; // in Bs.
  totalBs: number; // in Bs.
  paymentMethod: PaymentMethod;
  pagoMovilAccount?: PagoMovilAccountOption; // Cuenta destino cuando paymentMethod === 'Pago Móvil'
  treasuryAccountId?: string; // Cuenta de Tesorería donde ingresó el pago
  treasuryAccountName?: string; // Nombre de la cuenta de Tesorería (ej. Banesco Personal, Provincial, Banesco SMCC)
  treasuryMovementId?: string; // ID del movimiento de ingreso registrado en Tesorería
  paymentSplits?: SalePaymentSplit[]; // Desglose de pagos cuando paymentType === 'MIXTO'
  notes?: string;
  createdAt: string; // ISO date
  source: 'POS' | 'TIENDA_ONLINE' | 'TALLER' | 'TAPICERIA';

  // Vinculación con orden de taller / tapicería (sincronización automática en Base de Datos de Ventas)
  serviceOrderId?: string;
  serviceOrderNumber?: string;
  serviceEntryType?: ServiceOrderEntryType;

  // Modalidad de pago: De Contado, Pago Mixto, A Crédito, Sistema de Apartado o MercadoLibre
  paymentType?: SalePaymentType; // 'CONTADO' | 'CREDITO' | 'APARTADO' | 'MERCADOLIBRE' | 'MIXTO'
  creditDays?: number; // p. ej. 7, 15, 30 días
  creditDueDate?: string; // Fecha límite de pago (YYYY-MM-DD)
  creditPaidAmount?: number; // Monto abonado acumulado en USD
  creditPaidAmountBs?: number; // Monto exacto en Bs. del abono inicial (cuando se ingresa en Bolívares o su equivalente BCV)
  creditInitialPaymentCurrency?: PaymentCurrencyMode; // Moneda en la que se registró el abono inicial ('BS' o 'USD')
  creditStatus?: SaleCreditStatus; // 'PENDIENTE' | 'PAGADO' | 'ANULADO'
  creditPayments?: CreditPaymentRecord[]; // Historial de abonos parciales
  lastPaymentReminderSentAt?: string; // Fecha del último recordatorio de cobro enviado por WhatsApp

  // Control de Anulación de Venta / Cuenta por Cobrar
  isVoided?: boolean; // Indica si la venta/factura fue anulada
  voidedAt?: string; // Fecha y hora de anulación
  voidReason?: string; // Motivo de la anulación (error, prueba, devolución, etc.)
  stockRestoredOnVoid?: boolean; // Indica si los repuestos de esta venta ya fueron devueltos al inventario
  stockRestoredAt?: string; // Fecha y hora en que se devolvió el stock al inventario

  // MercadoLibre Comisión, Deuda y Logística de Envío/Retiro
  mercadolibreCommissionUSD?: number; // Comisión adeudada a MercadoLibre en USD
  mercadolibreCommissionRate?: number; // % de comisión aplicada
  mercadolibreFeeStatus?: 'PENDIENTE' | 'PAGADO'; // Estado de liquidación con MercadoLibre
  mercadolibreSettledAt?: string; // Fecha de liquidación
  mercadolibreDeliveryType?: MercadoLibreDeliveryType; // 'ENVIO' | 'RETIRO_TIENDA'
  mercadolibreShippingCourier?: MercadoLibreShippingCourier; // 'Zoom' | 'MRW' | 'Tealca' | 'Domesa'
  mercadolibreTrackingNumber?: string; // Número de guía de encomienda
  mercadolibreDeliveryStatus?: MercadoLibreDeliveryStatus; // 'EN_ESPERA_AGENCIA' | 'ENTREGADO_AGENCIA' | 'ENTREGADO_CLIENTE'
  mercadolibreDeliveryStatusUpdatedAt?: string; // Fecha/hora ISO de última actualización de seguimiento
  mercadolibreDeliveredAt?: string; // Fecha/hora ISO cuando fue entregado en agencia o retirado por el cliente

  // Gastos de Envío Nacional (Ventas a otros estados distintos a Mérida)
  hasShipping?: boolean;
  shippingCostUSD?: number;
  shippingCostBs?: number;
  shippingCurrencyMode?: PaymentCurrencyMode;
  shippingState?: string;
  shippingAgency?: string;
  shippingNotes?: string;
  shipmentTracking?: ShipmentTrackingInfo;

  // Atribución de vendedor / trabajador que registró la venta
  soldByUserId?: string;
  soldByUserName?: string;
  soldByUserRole?: UserRole;

  // Mano de obra interna de fabricación del forro (cortador y cosedor incluidos en el costo del forro)
  coverFabricationLabor?: SeatCoverFabricationLabor;
}

export function getMercadoLibreDeliveryStatusMeta(
  sale: Pick<
    Sale,
    'mercadolibreDeliveryType' | 'mercadolibreShippingCourier' | 'mercadolibreDeliveryStatus'
  >
): {
  status: MercadoLibreDeliveryStatus;
  isPickup: boolean;
  isDelivered: boolean;
  shortLabel: string;
  headline: string;
  description: string;
  progressPct: number;
} {
  const isPickup = sale.mercadolibreDeliveryType === 'RETIRO_TIENDA';
  const rawStatus: MercadoLibreDeliveryStatus =
    sale.mercadolibreDeliveryStatus || 'EN_ESPERA_AGENCIA';
  const courier = sale.mercadolibreShippingCourier || 'la agencia';

  if (isPickup) {
    const isDelivered = rawStatus === 'ENTREGADO_CLIENTE' || rawStatus === 'ENTREGADO_AGENCIA';
    return {
      status: isDelivered ? 'ENTREGADO_CLIENTE' : 'EN_ESPERA_AGENCIA',
      isPickup: true,
      isDelivered,
      shortLabel: isDelivered ? 'Entregado en tienda' : 'En espera de retiro',
      headline: isDelivered
        ? 'Entregado al cliente en Tienda Física'
        : 'En espera de retiro en Tienda Física',
      description: isDelivered
        ? 'Tu compra de MercadoLibre ya fue retirada y entregada en nuestra tienda física.'
        : 'Tu compra de MercadoLibre está lista y en espera para ser retirada en nuestra tienda física.',
      progressPct: isDelivered ? 100 : 50,
    };
  }

  const isDelivered = rawStatus === 'ENTREGADO_AGENCIA' || rawStatus === 'ENTREGADO_CLIENTE';
  return {
    status: isDelivered ? 'ENTREGADO_AGENCIA' : 'EN_ESPERA_AGENCIA',
    isPickup: false,
    isDelivered,
    shortLabel: isDelivered ? 'Entregado en agencia' : 'En espera de agencia',
    headline: isDelivered
      ? `Ya fue entregado en agencia (${courier})`
      : `En espera por ser entregado en la agencia (${courier})`,
    description: isDelivered
      ? `Tu paquete ya fue entregado en la agencia de envíos ${courier} y se encuentra en proceso de despacho.`
      : `Tu compra está confirmada y en espera por ser entregada en la agencia de envíos ${courier}.`,
    progressPct: isDelivered ? 100 : 50,
  };
}

export function isUpholsterySale(
  sale: Pick<Sale, 'source' | 'serviceOrderId' | 'serviceEntryType'> | null | undefined
): boolean {
  if (!sale) return false;
  return (
    sale.source === 'TAPICERIA' ||
    sale.serviceEntryType === 'ASIENTO' ||
    sale.serviceEntryType === 'FORRO'
  );
}

export function isMechanicWorkshopSale(
  sale: Pick<Sale, 'source' | 'serviceOrderId' | 'serviceEntryType'> | null | undefined
): boolean {
  if (!sale) return false;
  if (isUpholsterySale(sale)) return false;
  return (
    sale.source === 'TALLER' ||
    sale.serviceEntryType === 'MOTOCICLETA' ||
    Boolean(sale.serviceOrderId)
  );
}

export function isWorkshopSale(
  sale: Pick<Sale, 'source' | 'serviceOrderId' | 'serviceEntryType'> | null | undefined
): boolean {
  return isUpholsterySale(sale) || isMechanicWorkshopSale(sale);
}

export interface MercadoLibreEntry {
  id: string;
  createdAt: string; // ISO date
  description: string;
  amountUSD: number; // Monto en USD (positivo = comisión/cargo a pagar, negativo = abono/pago realizado)
  type: 'CARGO_MANUAL' | 'COMISION_VENTA' | 'ABONO_PAGO';
  saleInvoiceNumber?: string;
  status: 'PENDIENTE' | 'PAGADO';
}

export type WorkshopServiceType = 
  | 'Mecánica General'
  | 'Tapicería y Asientos'
  | 'Mantenimiento Preventivo'
  | 'Sistema Eléctrico'
  | 'Frenos y Suspensión'
  | 'Personalización y Modificación';

export type ServiceOrderStatus = 
  | 'CREADA' // Creada / En espera
  | 'EN_PROCESO' // En proceso
  | 'CULMINADA' // Culminado / Listo para entrega
  | 'ENTREGADA'; // Entregado / Finalizado

export type ExternalServicePaymentReceiverType =
  | 'EMPRESA'
  | 'PROVEEDOR_EXTERNO'
  | 'TECNICO'
  | 'OTRO';

export const EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS: Record<
  ExternalServicePaymentReceiverType,
  string
> = {
  EMPRESA: 'Nuestra empresa / Caja',
  PROVEEDOR_EXTERNO: 'Proveedor externo',
  TECNICO: 'Técnico / Mecánico',
  OTRO: 'Otro',
};

export interface ServiceItem {
  id: string;
  name: string;
  cost: number; // Costo del servicio en USD ($)
  technician?: string;
  technicianId?: string;
  notes?: string;
  isExternal?: boolean; // Servicio externo (tercerizado fuera de la empresa)
  externalProvider?: string; // Nombre del taller o proveedor externo
  externalPaymentReceiverType?: ExternalServicePaymentReceiverType; // Quién recibió el pago del servicio externo
  externalPaymentReceiverName?: string; // Nombre específico de quien recibió el pago
}

/**
 * Devuelve una etiqueta legible de quién recibió el pago de un servicio externo.
 */
export function formatExternalServicePaymentReceiver(
  item: Pick<
    ServiceItem,
    | 'isExternal'
    | 'externalProvider'
    | 'externalPaymentReceiverType'
    | 'externalPaymentReceiverName'
  >
): string {
  if (!item.isExternal) return '';
  const type = item.externalPaymentReceiverType;
  const typeLabel = type ? EXTERNAL_SERVICE_PAYMENT_RECEIVER_LABELS[type] : '';
  const cleanName = (item.externalPaymentReceiverName || '').trim();
  const cleanProvider = (item.externalProvider || '').trim();

  if (cleanName) {
    return typeLabel && type !== 'OTRO' ? `${typeLabel}: ${cleanName}` : cleanName;
  }
  if (type === 'PROVEEDOR_EXTERNO' && cleanProvider) {
    return `${typeLabel}: ${cleanProvider}`;
  }
  if (typeLabel) return typeLabel;
  if (cleanProvider) return cleanProvider;
  return 'Sin especificar';
}

/**
 * Calcula la base de mano de obra comisionable excluyendo servicios externos.
 * Si la orden no tiene `servicesList`, usa `laborCost`.
 */
export function getServiceOrderLaborCommissionBaseUSD(
  order: Pick<ServiceOrder, 'laborCost' | 'servicesList'>
): number {
  const list = Array.isArray(order.servicesList) ? order.servicesList : [];
  if (list.length > 0) {
    const internalSum = list.reduce(
      (acc, s) => acc + (s.isExternal ? 0 : Number(s.cost) || 0),
      0
    );
    return Math.round(internalSum * 100) / 100;
  }
  return Math.round((Number(order.laborCost) || 0) * 100) / 100;
}

export interface WorkshopServicePreset {
  id: string;
  name: string;
  cost: number; // Costo base preguardado en USD ($)
  scope?: 'GENERAL' | 'ASIENTO';
}

export type FuelLevel = 'Vacío' | '1/8' | '1/4' | '1/2' | '3/4' | 'Lleno';

export type ServiceOrderEntryType = 'MOTOCICLETA' | 'ASIENTO' | 'FORRO';

export type SeatCoverPurchaseChannel = 'MERCADOLIBRE' | 'TIENDA_FISICA' | 'TIENDA_ONLINE';
export type SeatCoverDeliveryMode = 'ENVIO' | 'RETIRO_TIENDA';
export type SeatCoverProductionStage =
  | 'RECIBIDO'
  | 'CORTADO'
  | 'COSIDO'
  | 'ENTREGADO_AGENCIA'
  | 'ENTREGADO_CLIENTE';

export const SEAT_COVER_CHANNEL_LABELS: Record<SeatCoverPurchaseChannel, string> = {
  MERCADOLIBRE: 'MercadoLibre',
  TIENDA_FISICA: 'Tienda Física',
  TIENDA_ONLINE: 'Tienda Online',
};

export interface SeatCoverProductionData {
  purchaseChannel: SeatCoverPurchaseChannel;
  deliveryMode: SeatCoverDeliveryMode;
  stage: SeatCoverProductionStage;
  isCut?: boolean;
  cutAt?: string;
  isSewn?: boolean;
  sewnAt?: string;
  isDeliveredToAgency?: boolean;
  deliveredToAgencyAt?: string;
  isDeliveredToCustomer?: boolean;
  deliveredToCustomerAt?: string;
  coverModel?: string; // Ej. "Bera SBR 150", "Suzuki DR 650", "KLR 650"
  coverColorMaterial?: string; // Ej. "Negro antideslizante costura roja"
  quantity?: number;
  shippingAgency?: string; // MRW, ZOOM, TEALCA, Domesa, etc.
  shippingCityState?: string; // Destino (ej. Valencia, Carabobo)
  shippingGuideNumber?: string; // Número de guía de envío
  shippingGuidePhoto?: string; // Foto de la guía de envíos (Drive / URL)
  shippingTrackingUrl?: string; // Link de rastreo del envío
  shipmentTracking?: ShipmentTrackingInfo; // Seguimiento de estatus de envío (5 etapas)
  mercadolibreNetUSD?: number; // Monto neto que le queda al negocio en USD (canal MercadoLibre)
  mercadolibreCommissionUSD?: number; // Comisión que se queda MercadoLibre en USD
  mercadolibreTreasuryAccountId?: string; // Cuenta de Tesorería donde cayó el pago
  mercadolibreTreasuryAccountName?: string; // Nombre legible de la cuenta destino
}

export interface SeatCoverFabricationLabor {
  cutterTechnicianId?: string;
  cutterName?: string;
  cutterPayUSD: number;
  sewerTechnicianId?: string;
  sewerName?: string;
  sewerPayUSD: number;
  materialCostUSD?: number; // Costo base de tela/materiales del forro en USD (opcional)
  totalCoverCostUSD?: number; // Costo total del forro = materialCostUSD + cutterPayUSD + sewerPayUSD
  coverSalePriceUSD?: number; // Precio de venta del forro (referencia para margen neto)
  updatedAt?: string;
}

export function isSeatCoverSaleItem(
  item: { name?: string; category?: string } | null | undefined
): boolean {
  if (!item) return false;
  const norm = (val?: string) =>
    (val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const name = norm(item.name);
  const category = norm(item.category);
  return (
    name.includes('forro') ||
    category.includes('forro') ||
    category.includes('tapiceria')
  );
}

export function hasSeatCoverFabricationLabor(
  labor?: Partial<SeatCoverFabricationLabor> | null
): boolean {
  if (!labor) return false;
  return Boolean(
    (labor.cutterName || '').trim() ||
      (labor.sewerName || '').trim() ||
      (Number(labor.cutterPayUSD) || 0) > 0 ||
      (Number(labor.sewerPayUSD) || 0) > 0 ||
      (Number(labor.materialCostUSD) || 0) > 0
  );
}

export function buildSeatCoverFabricationLabor(input: {
  cutterTechnicianId?: string;
  cutterName?: string;
  cutterPayUSD?: number | string;
  sewerTechnicianId?: string;
  sewerName?: string;
  sewerPayUSD?: number | string;
  materialCostUSD?: number | string;
  coverSalePriceUSD?: number;
}): SeatCoverFabricationLabor | undefined {
  const round2 = (v: number) => Math.max(0, Math.round((Number.isFinite(v) ? v : 0) * 100) / 100);
  const cutterName = (input.cutterName || '').trim();
  const sewerName = (input.sewerName || '').trim();
  const cutterPayUSD = round2(parseFloat(String(input.cutterPayUSD ?? 0).replace(',', '.')) || 0);
  const sewerPayUSD = round2(parseFloat(String(input.sewerPayUSD ?? 0).replace(',', '.')) || 0);
  const materialCostUSD = round2(
    parseFloat(String(input.materialCostUSD ?? 0).replace(',', '.')) || 0
  );

  if (!cutterName && !sewerName && cutterPayUSD <= 0 && sewerPayUSD <= 0 && materialCostUSD <= 0) {
    return undefined;
  }

  const totalCoverCostUSD = round2(materialCostUSD + cutterPayUSD + sewerPayUSD);
  const coverSalePriceUSD =
    input.coverSalePriceUSD !== undefined && Number(input.coverSalePriceUSD) > 0
      ? round2(Number(input.coverSalePriceUSD))
      : undefined;

  return {
    ...(input.cutterTechnicianId ? { cutterTechnicianId: input.cutterTechnicianId } : {}),
    ...(cutterName ? { cutterName } : {}),
    cutterPayUSD,
    ...(input.sewerTechnicianId ? { sewerTechnicianId: input.sewerTechnicianId } : {}),
    ...(sewerName ? { sewerName } : {}),
    sewerPayUSD,
    ...(materialCostUSD > 0 ? { materialCostUSD } : {}),
    totalCoverCostUSD,
    ...(coverSalePriceUSD !== undefined ? { coverSalePriceUSD } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export type ServiceOrderPaymentStatus = 'PENDIENTE' | 'ABONO' | 'PAGADO';

export type ServiceOrderPaymentDestination = 'NEGOCIO' | 'TECNICO_DEUDA_USD';

export type ServiceOrderPaymentConcept = 'MANO_DE_OBRA' | 'REPUESTOS' | 'GENERAL';

export type TechnicianDirectCollectionStatus =
  | 'PENDIENTE'
  | 'PARCIAL'
  | 'EN_DESCUENTO_SEMANAL'
  | 'ABONADO'
  | 'DESCONTADO'
  | 'COMPENSADO'
  | 'REVERSADO';

export interface TechnicianDebtPaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string; // ISO
  amountUSD: number; // Abono aplicado a la deuda en USD
  amountBs?: number; // Monto recibido en Bs si pagó en Bs
  currency: 'USD' | 'BS';
  rateType: 'BCV' | 'USDT' | 'MANUAL';
  rateUsed: number; // Tasa del día aplicada
  paymentMethod: PaymentMethod;
  pagoMovilAccount?: PagoMovilAccountOption;
  treasuryAccountId?: string;
  treasuryAccountName?: string;
  treasuryMovementId?: string;
  reference?: string;
  notes?: string;
}

export interface TechnicianDirectCollectionData {
  technicianId: string;
  technicianName: string;
  technicianPhone?: string;
  collectedCurrency: 'USD' | 'BS';
  collectedAmountNative: number; // Monto cobrado en moneda original
  rateType: 'BCV' | 'USDT' | 'MANUAL';
  rateApplied: number; // Tasa aplicada al convertir a USD de referencia
  collectedAmountUSD: number; // Monto cobrado convertido a USD
  commissionBaseUSD: number; // Base comisionable (mano de obra / orden)
  commissionMode: 'PERCENT' | 'FIXED';
  commissionRatePct: number; // % si aplica modo porcentaje
  commissionFixedUSD?: number; // Monto fijo si aplica modo fijo
  commissionAmountUSD: number; // Comisión calculada en USD
  netDebtUSD: number; // max(0, cobradoUSD - comisiónUSD)
  technicianCreditUSD: number; // max(0, comisiónUSD - cobradoUSD)
  commissionCompensatedUSD: number; // min(cobradoUSD, comisiónUSD) compensada en el cruce
  paidToBusinessUSD: number; // Acumulado abonado/entregado a Tesorería
  weeklyDeductedUSD: number; // Acumulado descontado en nómina semanal
  remainingDebtUSD: number; // Saldo pendiente de deuda hacia el negocio
  status: TechnicianDirectCollectionStatus;
  linkedCommissionId?: string;
  paymentConcept?: ServiceOrderPaymentConcept; // 'MANO_DE_OBRA' | 'REPUESTOS' | 'GENERAL'
  collectionDate: string; // YYYY-MM-DD
  reference?: string;
  notes?: string;
  repayments?: TechnicianDebtPaymentRecord[];
  sentToWeeklyPayrollWeekStart?: string; // Lunes YYYY-MM-DD si fue enviado a descuento semanal
  weeklyPayrollSettledAt?: string; // ISO cuando se descontó en pago semanal
  weeklyPayrollTag?: string; // Etiqueta [NOMINA:userId:weekStart]
  reversedAt?: string;
  reversedReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ServiceOrderPaymentRecord {
  id: string;
  date: string; // ISO string
  amountUSD: number;
  amountBs: number;
  currencyMode?: PaymentCurrencyMode; // 'BS' | 'USD'
  bcvRate: number;
  paymentMethod: PaymentMethod;
  destination?: ServiceOrderPaymentDestination; // 'NEGOCIO' (default) | 'TECNICO_DEUDA_USD'
  paymentConcept?: ServiceOrderPaymentConcept; // 'MANO_DE_OBRA' | 'REPUESTOS' | 'GENERAL'
  directCollection?: TechnicianDirectCollectionData;
  pagoMovilAccount?: PagoMovilAccountOption;
  treasuryAccountId?: string;
  treasuryAccountName?: string;
  treasuryMovementId?: string;
  reference?: string;
  notes?: string;
}

export interface ServiceOrder {
  id: string;
  orderNumber: string; // e.g., ORD-2026-0045
  entryType?: ServiceOrderEntryType; // 'MOTOCICLETA' (por defecto), 'ASIENTO' (solo asiento) o 'FORRO' (fabricación solo forro)
  isQuickOrder?: boolean; // true cuando es una orden rápida/express atendida fuera del taller sin ingreso formal
  sourceSaleId?: string; // ID de la venta POS que originó esta orden (evita duplicar venta, stock o caja)
  sourceInvoiceNumber?: string; // Número de factura POS vinculada (ej. FAC-0045)
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerDocument?: string;
  motorcycleId?: string; // Referencia a CustomerMotorcycle registrada en el cliente
  motorcycle: Motorcycle;
  serviceType: WorkshopServiceType;
  fuelLevel: FuelLevel;
  isWarranty?: boolean; // true cuando la moto ingresa por garantía de un trabajo anterior
  warrantyOriginalOrderNumber?: string; // Referencia opcional a la orden anterior cubierta por garantía
  warrantyNotes?: string; // Detalle breve del trabajo anterior o motivo de garantía
  reportedIssue: string; // Motivo de ingreso / falla reportada / trabajo por hacerle al asiento o forro
  diagnosis?: string; // Diagnóstico técnico del mecánico/tapicero
  seatIntakePhoto?: string; // Foto obligatoria de cómo se recibió el asiento (Data URL comprimido)
  seatDeliveryPhoto?: string; // Foto de cómo se entregó el asiento (Data URL comprimido)
  coverProduction?: SeatCoverProductionData; // Datos específicos de fabricación de Solo Forro y seguimiento de envío
  coverFabricationLabor?: SeatCoverFabricationLabor; // Cortador, cosedor y pagos incluidos dentro del costo del forro
  partsUsed: SaleItem[]; // Repuestos sacados de inventario o agregados (en USD)
  laborCost: number; // Costo total de mano de obra en USD
  servicesList?: ServiceItem[]; // Servicios adicionales y reparaciones detalladas
  totalCost: number; // Total en USD
  bcvRate?: number; // Tasa BCV aplicada
  totalCostBs?: number; // Total equivalente en Bs.
  paymentStatus?: ServiceOrderPaymentStatus; // 'PENDIENTE' | 'ABONO' | 'PAGADO'
  paidAmountUSD?: number; // Monto total abonado / pagado acumulado en USD
  paidAmountBs?: number; // Monto total abonado / pagado acumulado en Bs.
  payments?: ServiceOrderPaymentRecord[]; // Historial de abonos o pago total
  status: ServiceOrderStatus;
  assignedTechnician?: string;
  assignedTechnicianId?: string;
  assignedTechnicianPhone?: string;
  skipCommissionSync?: boolean;
  estimatedDelivery?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export function isSeatCoverOrder(
  order: Pick<ServiceOrder, 'entryType' | 'coverProduction'> | null | undefined
): boolean {
  if (!order) return false;
  return order.entryType === 'FORRO' || Boolean(order.coverProduction);
}

export function deriveSeatCoverStage(
  data?: Partial<SeatCoverProductionData> | null
): SeatCoverProductionStage {
  if (!data) return 'RECIBIDO';
  if (data.deliveryMode === 'ENVIO' && data.isDeliveredToAgency) {
    return 'ENTREGADO_AGENCIA';
  }
  if (data.isDeliveredToCustomer) {
    return 'ENTREGADO_CLIENTE';
  }
  if (data.isSewn) {
    return 'COSIDO';
  }
  if (data.isCut) {
    return 'CORTADO';
  }
  return 'RECIBIDO';
}

export function mapSeatCoverStageToOrderStatus(
  stage: SeatCoverProductionStage
): ServiceOrderStatus {
  switch (stage) {
    case 'ENTREGADO_AGENCIA':
    case 'ENTREGADO_CLIENTE':
      return 'ENTREGADA';
    case 'COSIDO':
      return 'CULMINADA';
    case 'CORTADO':
      return 'EN_PROCESO';
    default:
      return 'CREADA';
  }
}

export function isSeatUpholsteryOrder(
  order: Pick<ServiceOrder, 'entryType' | 'serviceType' | 'coverProduction'>
): boolean {
  return (
    order.entryType === 'ASIENTO' ||
    order.entryType === 'FORRO' ||
    Boolean(order.coverProduction) ||
    (!order.entryType && order.serviceType === 'Tapicería y Asientos')
  );
}

export function getServiceOrderPaymentSummary(
  order: Pick<ServiceOrder, 'totalCost' | 'bcvRate' | 'totalCostBs' | 'paymentStatus' | 'paidAmountUSD' | 'paidAmountBs' | 'payments'>,
  fallbackRate: number = 1
): {
  paymentStatus: ServiceOrderPaymentStatus;
  totalUSD: number;
  totalBs: number;
  paidUSD: number;
  paidBs: number;
  remainingUSD: number;
  remainingBs: number;
  paymentsCount: number;
} {
  const rate = order.bcvRate && order.bcvRate > 0 ? order.bcvRate : fallbackRate > 0 ? fallbackRate : 1;
  const totalUSD = Math.max(0, Math.round((Number(order.totalCost) || 0) * 100) / 100);
  const totalBs = Math.round(((order.totalCostBs !== undefined && order.totalCostBs > 0 ? order.totalCostBs : totalUSD * rate)) * 100) / 100;
  const rawRecords = Array.isArray(order.payments) ? order.payments : [];
  const records = rawRecords.filter(
    (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
  );
  const sumRecordsUSD = records.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0);
  const sumRecordsBs = records.reduce((s, p) => s + (Number(p.amountBs) || 0), 0);

  let paidUSD = records.length > 0
    ? Math.round(sumRecordsUSD * 100) / 100
    : Math.max(0, Math.round((Number(order.paidAmountUSD) || 0) * 100) / 100);
  let paidBs = records.length > 0
    ? Math.round(sumRecordsBs * 100) / 100
    : order.paidAmountBs !== undefined
    ? Math.max(0, Math.round((Number(order.paidAmountBs) || 0) * 100) / 100)
    : Math.round(paidUSD * rate * 100) / 100;

  let paymentStatus: ServiceOrderPaymentStatus;
  if (order.paymentStatus === 'PAGADO' && (records.length === 0 || totalUSD === 0 || paidUSD >= totalUSD - 0.02)) {
    paymentStatus = 'PAGADO';
    if (records.length === 0 && paidUSD < totalUSD) {
      paidUSD = totalUSD;
      paidBs = totalBs;
    }
  } else if (totalUSD > 0 && paidUSD >= totalUSD - 0.02) {
    paymentStatus = 'PAGADO';
  } else if (paidUSD > 0.009) {
    paymentStatus = 'ABONO';
  } else if (order.paymentStatus === 'PAGADO') {
    paymentStatus = 'PAGADO';
  } else {
    paymentStatus = 'PENDIENTE';
  }

  const remainingUSD = paymentStatus === 'PAGADO' ? 0 : Math.max(0, Math.round((totalUSD - paidUSD) * 100) / 100);
  const remainingBs = paymentStatus === 'PAGADO' ? 0 : Math.max(0, Math.round(remainingUSD * rate * 100) / 100);

  return {
    paymentStatus,
    totalUSD,
    totalBs,
    paidUSD,
    paidBs,
    remainingUSD,
    remainingBs,
    paymentsCount: records.length,
  };
}

export type OnlineOrderStatus = 'PENDIENTE_PAGO' | 'CONFIRMADO' | 'EN_ALISTAMIENTO' | 'LISTO_ENTREGA' | 'ENTREGADO' | 'CANCELADO';

export type ShippingAgency = 'MRW' | 'ZOOM' | 'TEALCA';

export type OnlineOrderDeliveryType = 'DOMICILIO' | 'RETIRO_TIENDA' | 'ENVIO_NACIONAL';

export interface OnlineOrder {
  id: string;
  orderCode: string; // e.g. PED-9821
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerDocument?: string; // Cédula o RIF del cliente comprador
  customerAddress?: string;
  customerCity?: string;
  customerState?: string;
  deliveryType: OnlineOrderDeliveryType;
  shippingAgency?: ShippingAgency;
  agencyAddress?: string;
  recipientDocument?: string;
  recipientName?: string;
  recipientPhone?: string;
  items: SaleItem[];
  subtotalBeforeDiscount?: number; // Subtotal regular en USD antes de descuentos al mayor
  wholesaleDiscountTotal?: number; // Total ahorrado por descuentos al mayor en USD
  total: number; // in USD
  bcvRate: number; // Tasa BCV
  totalBs: number; // in Bs.
  paymentMethod: PaymentMethod;
  paymentProofReference?: string;
  status: OnlineOrderStatus;
  shipmentTracking?: ShipmentTrackingInfo;
  createdAt: string;
  notes?: string;
}

export type MercadoLibreThermometerLevel = 1 | 2 | 3 | 4 | 5;

export type MercadoLibreMedal =
  | 'MERCADOLIDER_PLATINUM'
  | 'MERCADOLIDER_GOLD'
  | 'MERCADOLIDER'
  | 'VERIFIED_SELLER';

export interface MercadoLibreReputationConfig {
  enabled: boolean;
  profileUrl: string;
  sellerId: string;
  sellerName: string;
  medal: MercadoLibreMedal;
  thermometerLevel: MercadoLibreThermometerLevel;
  salesCountLabel: string; // Opcional, ej: "+500" o "+1.000"
  positiveRatingLabel: string; // Opcional, ej: "99%" o "100%"
  yearsSellingLabel: string; // Opcional, ej: "+5 años"
  goodAttention: boolean;
  onTimeDelivery: boolean;
  highlightNote?: string;
}

export const DEFAULT_MERCADOLIBRE_REPUTATION: MercadoLibreReputationConfig = {
  enabled: true,
  profileUrl:
    'https://listado.mercadolibre.com.ve/_CustId_192645971?item_id=MLV579655777&category_id=MLV430629&seller_id=192645971&client=recoview-selleritems&recos_listing=true#origin=vip&component=sellerData&typeSeller=classic',
  sellerId: '192645971',
  sellerName: 'Servimotos Cristo Centro',
  medal: 'VERIFIED_SELLER',
  thermometerLevel: 5,
  salesCountLabel: '',
  positiveRatingLabel: '',
  yearsSellingLabel: '',
  goodAttention: true,
  onTimeDelivery: true,
  highlightNote: 'Consulta nuestras ventas y calificaciones reales directamente en MercadoLibre Venezuela.',
};

export interface ShippingAgencyLinkPreset {
  name: string;
  trackingBaseUrl: string;
}

export const DEFAULT_SHIPPING_AGENCY_LINKS: ShippingAgencyLinkPreset[] = [
  { name: 'MRW', trackingBaseUrl: 'https://mrwve.com/' },
  { name: 'ZOOM', trackingBaseUrl: 'https://zoom.red/' },
  { name: 'TEALCA', trackingBaseUrl: 'https://www.tealca.com/rastreo/' },
  { name: 'Domesa', trackingBaseUrl: 'https://www.domesa.com.ve/' },
];

export function isLegacyZoomTrackingUrl(url?: string): boolean {
  if (!url) return false;
  const normalized = url.trim().toLowerCase().replace(/\/+$/, '');
  return normalized === 'https://zoom.red/rastreo-de-envios-personas' ||
    normalized === 'http://zoom.red/rastreo-de-envios-personas';
}

export function sanitizeShippingTrackingUrl(
  url?: string,
  zoomReplacement = 'https://zoom.red/'
): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (isLegacyZoomTrackingUrl(trimmed)) {
    return zoomReplacement;
  }
  return trimmed;
}

export type ShippingTrackingStatus =
  | 'RECIBIDO_TALLER'
  | 'DESPACHADO'
  | 'EN_TRANSITO'
  | 'EN_AGENCIA_DESTINO'
  | 'ENTREGADO';

export interface ShippingTrackingStepMeta {
  id: ShippingTrackingStatus;
  label: string;
  shortLabel: string;
  order: number;
}

export const SHIPPING_TRACKING_STEPS: ShippingTrackingStepMeta[] = [
  { id: 'RECIBIDO_TALLER', label: 'Recibido en taller', shortLabel: 'En taller', order: 1 },
  { id: 'DESPACHADO', label: 'Despachado', shortLabel: 'Despachado', order: 2 },
  { id: 'EN_TRANSITO', label: 'En tránsito', shortLabel: 'En tránsito', order: 3 },
  { id: 'EN_AGENCIA_DESTINO', label: 'En agencia destino', shortLabel: 'Agencia destino', order: 4 },
  { id: 'ENTREGADO', label: 'Entregado', shortLabel: 'Entregado', order: 5 },
];

export const PRIMARY_SHIPPING_AGENCIES = ['ZOOM', 'MRW', 'TEALCA'] as const;

export interface ShipmentTrackingInfo {
  agency: string; // 'ZOOM' | 'MRW' | 'TEALCA' | custom
  guideNumber: string;
  status: ShippingTrackingStatus;
  trackingUrl?: string;
  updatedAt?: string;
  statusHistory?: Partial<Record<ShippingTrackingStatus, string>>;
}

export function getShippingTrackingStepIndex(status?: ShippingTrackingStatus): number {
  const idx = SHIPPING_TRACKING_STEPS.findIndex((s) => s.id === status);
  return idx >= 0 ? idx : 0;
}

export function getShippingTrackingStatusLabel(status?: ShippingTrackingStatus): string {
  const found = SHIPPING_TRACKING_STEPS.find((s) => s.id === status);
  return found ? found.label : SHIPPING_TRACKING_STEPS[0].label;
}

export function resolveShippingAgencyPortalUrl(
  agency?: string,
  customUrl?: string,
  presets?: ShippingAgencyLinkPreset[]
): string {
  const activePresets =
    Array.isArray(presets) && presets.length > 0 ? presets : DEFAULT_SHIPPING_AGENCY_LINKS;
  const zoomPreset = activePresets.find((p) => p.name.trim().toLowerCase() === 'zoom');
  const zoomReplacement = sanitizeShippingTrackingUrl(zoomPreset?.trackingBaseUrl) || 'https://zoom.red/';

  const normalizedCustom = sanitizeShippingTrackingUrl(customUrl, zoomReplacement);
  if (normalizedCustom) {
    return /^https?:\/\//i.test(normalizedCustom) ? normalizedCustom : `https://${normalizedCustom}`;
  }

  const normalizedAgency = (agency || '').trim().toLowerCase();
  if (normalizedAgency) {
    const matched = activePresets.find(
      (p) =>
        p.name.trim().toLowerCase() === normalizedAgency ||
        normalizedAgency.includes(p.name.trim().toLowerCase()) ||
        p.name.trim().toLowerCase().includes(normalizedAgency)
    );
    if (matched?.trackingBaseUrl) {
      const cleaned = sanitizeShippingTrackingUrl(matched.trackingBaseUrl, zoomReplacement);
      if (cleaned) {
        return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
      }
    }
  }

  if (normalizedAgency.includes('zoom')) return zoomReplacement;
  if (normalizedAgency.includes('tealca')) return 'https://www.tealca.com/rastreo/';
  if (normalizedAgency.includes('domesa')) return 'https://www.domesa.com.ve/';
  return 'https://mrwve.com/';
}

export interface BusinessSettings {
  name: string;
  commercialName: string;
  onlineStoreName?: string; // Nombre de la tienda online pública para clientes (ej: Mercado Moto CC)
  onlineStoreSlug?: string; // Slug de la URL pública (ej: mercadomotocc)
  rif: string; // RIF venezolano (ej: J-40982315-0)
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  state: string; // Estado venezolano
  city: string; // Ciudad venezolana
  bcvRate: number; // Tasa oficial del Banco Central de Venezuela (Bs/USD) — tasa_bcv
  bcvLastUpdated?: string; // Fecha y hora de última sincronización
  bcvOfficialDate?: string; // Fecha Valor oficial reportada por el BCV
  bcvValueDateISO?: string; // Fecha Valor en formato YYYY-MM-DD (ej: 2026-12-07) para evitar retrocesos a tasas anteriores
  bcvSource?: string; // Fuente oficial (bcv.org.ve)
  bcvSyncedAtISO?: string; // Timestamp ISO de la última actualización oficial de tasa BCV
  usdtRate?: number; // Tasa referencia USDT Binance (Bs/USDT) — tasa_usdt (Solo Admin)
  usdtLastUpdated?: string; // Fecha y hora de última actualización USDT
  usdtSource?: string; // Fuente de la tasa USDT (Binance / Manual)
  currencySymbol: string; // $
  secondaryCurrencySymbol: string; // Bs.
  bankDetails: {
    // Pago Móvil
    pagoMovilBank: string;
    pagoMovilPhone: string;
    pagoMovilId: string; // CI o RIF
    pagoMovilHolder: string;
    pagoMovilQrUrl?: string;
    // Transferencia Bancaria en Bs
    bankTransferName: string;
    bankTransferAccount: string;
    bankTransferType: string;
    bankTransferHolder: string;
    bankTransferRif: string;
    // Divisas
    binancePayId?: string;
  };
  invoiceDisclaimer: string;
  warrantyPolicy: string;
  customCategories?: string[];
  hiddenDefaultCategories?: string[];
  customModelCategories?: string[];
  hiddenDefaultModelCategories?: string[];
  customExpenseCategories?: string[];
  customIncomeCategories?: string[];
  customCommitmentCategories?: string[];
  // Cloudinary (subida pública sin firma para fotos del catálogo, taller y compras)
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
  customExpensePosBanks?: string[];
  customWorkshopServicePresets?: WorkshopServicePreset[];
  savedMaterialSuppliers?: string[];
  personalOwnerAliases?: string[];
  personalIncomeCategories?: string[];
  personalExpenseCategories?: string[];
  dismissedPersonalValeKeys?: string[];
  mercadoLibreReputation?: MercadoLibreReputationConfig;
  shippingAgencyLinks?: ShippingAgencyLinkPreset[];
  // Alertas automáticas por Telegram (solo administrador)
  telegramBotToken?: string;
  telegramChatId?: string;
  telegramAlertsEnabled?: boolean;
}

export interface Technician {
  id: string;
  name: string;
  phone: string; // WhatsApp para notificaciones de pago
  documentId?: string; // Cédula V- / E-
  specialty?: string; // Ej. Mecánica General, Tapicería, Electricidad
  commissionRate: number; // Porcentaje de comisión por defecto (0 - 100)
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ServiceCommissionStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADO';

export type ServiceCommissionRoleTag = 'GENERAL' | 'CORTE_FORRO' | 'COSTURA_FORRO';

export interface ServiceCommission {
  id: string;
  serviceOrderId?: string;
  saleId?: string; // ID de venta POS vinculada (ej. venta directa de forro con corte y costura)
  roleTag?: ServiceCommissionRoleTag; // Distingue comisiones fijas de corte/costura de forro de comisiones generales
  orderNumber: string; // e.g., ORD-2026-0004 o FACT-2026-0191 o MAN-0001
  technicianId: string;
  technicianName: string;
  technicianPhone?: string;
  motorcycleLabel: string;
  customerName?: string;
  serviceDescription: string;
  baseAmountUSD: number; // Monto base comisionable (Mano de Obra / Servicio) en USD
  commissionRate: number; // % aplicado en esta orden
  commissionAmountUSD: number; // Monto total de comisión generada en USD
  paidAmountUSD: number; // Monto abonado / pagado acumulado en USD
  status: ServiceCommissionStatus;
  compensatedByDirectCollectionPaymentId?: string; // ID del pago cobrado directo por el técnico
  compensatedAmountUSD?: number; // Monto compensado en el cruce directo (evita doble pago)
  compensatedNote?: string;
  workDate: string; // Fecha de la orden/reparación ISO
  createdAt: string;
  updatedAt?: string;
  notes?: string;
}

export interface TechnicianPayoutItem {
  commissionId: string;
  orderNumber: string;
  motorcycleLabel: string;
  serviceDescription: string;
  baseAmountUSD: number;
  commissionRate: number;
  commissionAmountUSD: number;
  amountPaidInThisPayoutUSD: number;
  previousPaidUSD: number;
  remainingAfterPayoutUSD: number;
}

export interface TechnicianPayout {
  id: string;
  payoutNumber: string; // e.g., LIQ-2026-0001
  technicianId: string;
  technicianName: string;
  technicianPhone?: string;
  technicianDocument?: string;
  amountUSD: number;
  bcvRate: number;
  amountBs: number;
  paymentMethod: PaymentMethod;
  reference?: string;
  notes?: string;
  treasuryAccountId?: string;
  treasuryAccountName?: string;
  treasuryMovementId?: string;
  deductedFromTreasury?: boolean;
  commissionItems: TechnicianPayoutItem[];
  totalPaidToTechnicianAfterPayoutUSD?: number;
  remainingDebtUSD: number; // Deuda total restante con el técnico después de este pago
  remainingDebtBs: number;
  createdAt: string;
  updatedAt?: string;
}

export interface Supplier {
  id: string;
  code: string; // Código único del proveedor (ej: PROV-001)
  name: string; // Razón social / nombre del proveedor
  rif?: string; // RIF / Documento fiscal opcional
  vendorName: string; // Nombre del vendedor asignado
  vendorPhone: string; // Teléfono WhatsApp del vendedor
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type PurchasePaymentCurrency = 'DIVISAS' | 'USDT' | 'BS';

export interface PurchaseOrderItem {
  id?: string;
  productId?: string;
  sku?: string;
  barcode?: string;
  name: string;
  category?: string;
  categories?: ProductCategory[]; // Múltiples categorías asignadas (la primera coincide con category)
  description?: string;
  brand?: string;
  compatibility?: string;
  modelCategories?: string[]; // Categorías de modelos de motos especializados para filtro en tienda online
  warehouseLocation?: string;
  invoiceDate?: string; // Fecha de factura de compra YYYY-MM-DD
  weight?: number; // Peso del artículo (0 indica limpiar peso previo al sincronizar un producto existente)
  weightUnit?: ProductWeightUnit; // Unidad de peso ('kg' | 'g')
  unitOfMeasure?: string; // Unidad de medida de venta (UNIDAD, METRO, PAR, JUEGO, etc. o personalizada)
  tracksInventory?: boolean; // true/undefined = controla stock físico; false = fabricación bajo pedido
  productionTimeLabel?: string; // Tiempo estimado de fabricación cuando tracksInventory === false
  productionTimeNote?: string; // Aviso al cliente sobre tiempo de fabricación y cortes de luz
  imageUrl?: string;
  imageUrls?: string[]; // Galería de múltiples fotos del repuesto (la primera coincide con imageUrl)
  quantity: number;
  unitCostUSD: number;
  costCurrencyOrigin?: ProductCostOrigin; // 'DIVISAS' | 'BS_BCV'
  costPriceBs?: number; // Costo unitario en Bs si fue cotizado a tasa BCV
  referenceCostUSD?: number; // Costo unitario de referencia en divisas ajustado por brecha BCV/USDT
  salePriceUSD?: number; // Precio de venta comercial USD-BCV para inventario y facturación
  salePriceRefUSD?: number; // SOLO ADMIN: Precio de venta de referencia en divisas
  salePriceBsBcv?: number; // Precio de venta comercial en Bs a tasa BCV
  targetProfitPct?: number; // SOLO ADMIN: % de utilidad objetivo guardado para referencia interna
  minStock?: number;
  wholesaleTiers?: WholesaleDiscountTier[]; // Escalas de descuento al mayor específicas de este repuesto
  hasVariants?: boolean; // true cuando el artículo usa variantes (tallas, medidas, colores)
  variants?: ProductVariant[]; // Variantes del artículo (en la orden, `stock` guarda la cantidad comprada por variante)
  totalCostUSD: number;
  applyFreight?: boolean; // true/undefined = suma automáticamente el % de flete al costo en inventario; false = excluye este artículo del flete
  isNewProduct?: boolean;
}

export interface PurchasePaymentRecord {
  id: string;
  date: string; // ISO string
  amountUSD: number;
  amountBs: number;
  bcvRate: number;
  currencyCategory: PurchasePaymentCurrency; // 'DIVISAS' | 'USDT' | 'BS'
  paymentMethod: string; // Ej: 'Divisas ($ Efectivo)', 'USDT (Binance Pay)', 'Bolívares (Pago Móvil)', 'Bolívares (Transferencia)'
  reference?: string;
  notes?: string;
  treasuryAccountId?: string; // Cuenta de Tesorería de la cual se descontó el abono
  treasuryAccountName?: string; // Nombre de la cuenta de Tesorería descontada
  treasuryMovementId?: string; // ID del movimiento espejo creado en Tesorería
  deductedFromTreasury?: boolean; // Indica si este abono descontó liquidez en Tesorería
}

export type PurchaseOrderPaymentStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADO';
export type PurchaseOrderReceivedStatus = 'PENDIENTE' | 'RECIBIDA';
export type PurchaseOrderCurrencyCondition = 'DIVISAS' | 'BS_BCV';

export interface PurchaseOrder {
  id: string;
  orderNumber: string; // Correlativo interno: OC-2026-0001
  supplierInvoiceNumber?: string; // Nro. factura física del proveedor (opcional)
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  vendorName: string;
  vendorPhone: string;
  items: PurchaseOrderItem[];
  totalUSD: number;
  bcvRate: number;
  totalBs: number;
  declaredInvoiceTotalUSD?: number; // Monto total de la factura declarado antes de cargar artículos (opcional; base para calcular el % de flete)
  hasFreight?: boolean; // Indica si se pagó flete en el pedido
  freightAmountUSD?: number; // Monto del flete en USD (solo se prorratea al costo en inventario; no suma a totalUSD ni abonos)
  freightPercentage?: number; // % que representa el flete sobre la base de la factura (4 decimales)
  paymentType: 'CONTADO' | 'CREDITO';
  paymentCurrencyCondition?: PurchaseOrderCurrencyCondition; // 'DIVISAS' | 'BS_BCV'
  creditDays?: number; // Días de crédito si paymentType === 'CREDITO'
  creditDueDate?: string; // Fecha de vencimiento YYYY-MM-DD
  paymentStatus: PurchaseOrderPaymentStatus; // 'PENDIENTE' | 'PARCIAL' | 'PAGADO'
  paidAmountUSD: number;
  payments: PurchasePaymentRecord[];
  initialPaymentCurrency?: PurchasePaymentCurrency;
  initialPaymentMethod?: string;
  receivedStatus: PurchaseOrderReceivedStatus; // 'PENDIENTE' | 'RECIBIDA'
  receivedDate?: string; // Fecha de llegada YYYY-MM-DD
  stockApplied?: boolean; // Controla que los repuestos se sumen al inventario una sola vez
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Sueldos y Nómina',
  'Vales / Adelantos de Sueldo',
  'Compra Materia Prima (Tapicería)',
  'Papelería y Oficina',
  'Limpieza y Aseo',
  'Servicios Públicos (Luz, Agua, Internet)',
  'Alquiler y Condominio',
  'Mantenimiento y Equipos',
  'Transporte y Envíos',
  'Publicidad y Marketing',
  'Impuestos y Tasas',
  'Otros Gastos',
];

export const DEFAULT_INCOME_CATEGORIES: string[] = [
  'Ingreso de Ventas / Caja',
  'Cobro de Clientes / Abonos',
  'Servicios de Taller',
  'Aporte de Capital / Socios',
  'Reembolso / Devolución',
  'Otros Ingresos',
];

export const DEFAULT_EXPENSE_POS_BANKS: string[] = [
  'Banesco Personal',
  'Provincial',
];

export type ExpensePaymentCurrency =
  | 'BS'
  | 'PUNTO_VENTA'
  | 'USDT'
  | 'EFECTIVO_BS'
  | 'EFECTIVO_USD';

export type ExpensePaymentMethod =
  | 'Bolívares (Transferencia / Pago Móvil)'
  | 'Pago Móvil'
  | 'Transferencia Bancaria Bs'
  | 'Punto de Venta (Bs)'
  | 'USDT (Binance Pay)'
  | 'Efectivo Bs'
  | 'Efectivo en Dólares ($)';

export interface BusinessExpense {
  id: string;
  expenseNumber: string; // Correlativo GAS-2026-0001
  date: string; // Fecha del gasto YYYY-MM-DD
  category: string; // Sueldo, Papelería, Limpieza o categoría personalizada
  description: string; // Detalle del gasto
  beneficiary?: string; // Empleado, comercio o proveedor del servicio
  amountUSD: number; // Monto equivalente en USD
  bcvRate: number; // Tasa BCV aplicada
  amountBs: number; // Monto equivalente en Bolívares
  paymentCurrencyType: ExpensePaymentCurrency; // 'BS' | 'PUNTO_VENTA' | 'USDT' | 'EFECTIVO_BS' | 'EFECTIVO_USD'
  paymentMethod: ExpensePaymentMethod;
  bsPaymentChannel?: 'PAGO_MOVIL' | 'TRANSFERENCIA'; // Distingue Pago Móvil vs Transferencia cuando paymentCurrencyType === 'BS'
  cardBank?: string; // Banco de la tarjeta usada cuando se paga por Punto de Venta (ej. Banesco Personal, Provincial o banco agregado)
  bankCommissionPercent?: number; // % de comisión bancaria aplicado (ej. 0.3% interbancario Pago Móvil)
  bankCommissionUSD?: number; // Comisión bancaria en USD descontada de Tesorería
  bankCommissionBs?: number; // Comisión bancaria en Bs. descontada de Tesorería
  bankCommissionMovementId?: string; // ID del movimiento vinculado de Comisión Bancaria en Tesorería
  reference?: string; // Número de referencia o comprobante
  notes?: string;
  treasuryAccountId?: string; // Cuenta de Tesorería de la cual se descontó el gasto
  treasuryAccountName?: string; // Nombre de la cuenta descontada
  treasuryMovementId?: string; // ID del movimiento espejo creado en Tesorería
  deductedFromTreasury?: boolean; // Indica si el gasto descontó liquidez en Tesorería
  isSalaryAdvance?: boolean; // Indica si es un vale / adelanto al sueldo de un trabajador
  linkedCommitmentId?: string; // ID del compromiso (sueldo/gasto fijo) del cual se descontó el vale
  linkedCommitmentTitle?: string; // Nombre descriptivo del sueldo/compromiso descontado
  salaryAdvanceAppliedUSD?: number; // Monto USD efectivamente descontado del compromiso
  createdAt: string;
  updatedAt?: string;
}

export type TreasuryAccountGroup = 'EFECTIVO' | 'BANCO_NACIONAL' | 'BILLETERA_DIVISAS';

export interface TreasuryAccount {
  id: string;
  name: string; // Ej: Caja Efectivo USD, Banco Mercantil Bs, Binance USDT
  group: TreasuryAccountGroup;
  currency: 'USD' | 'BS' | 'USDT';
  balanceUSD: number; // Saldo actual equivalente en USD
  nativeBalance: number; // Saldo en moneda nativa de la cuenta (Bs o USD/USDT)
  institution?: string; // Ej: Banesco, Mercantil, Binance, Caja Mostrador
  accountNumber?: string; // Últimos dígitos o identificador opcional
  isPersonalAccount?: boolean; // Si es true, NO suma en Tesorería del negocio (Cuenta Personal del dueño)
  ownerName?: string; // Nombre del dueño / titular de la cuenta personal
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type TreasuryCommitmentCategory =
  | 'GASTOS_FIJOS'
  | 'NOMINA_SUELDOS'
  | 'PROVEEDORES'
  | (string & {});

export const DEFAULT_COMMITMENT_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'GASTOS_FIJOS', label: 'Gastos Fijos' },
  { id: 'NOMINA_SUELDOS', label: 'Nómina / Sueldos' },
  { id: 'PROVEEDORES', label: 'Proveedores' },
];

export type TreasuryCommitmentPaymentCurrency = 'EFECTIVO_USD' | 'BS';

export type TreasuryCommitmentRateType = 'BCV' | 'EURO' | 'USDT';

export type TreasuryCommitmentDisplayStatus = 'PAGADO' | 'PENDIENTE' | 'PROXIMO_VENCER';

export type TreasuryCommitmentRecurrence = 'UNICO' | 'DIARIO' | 'SEMANAL' | 'QUINCENAL' | 'MENSUAL';

export type TreasuryCommitmentRecurrenceMode = 'PROGRESIVO' | 'MES_COMPLETO';

export type TreasuryAutoDeductMode = 'AUTO_DEDUCT' | 'PENDIENTE_CONCILIAR';

export type TreasuryReconciliationStatus = 'PENDIENTE_CONCILIAR' | 'CONCILIADO';

export interface TreasuryCommitment {
  id: string;
  title: string; // Ej: Alquiler local, Sueldo mecánico, Factura proveedor X
  workerName?: string; // Nombre del trabajador asignado (para Nómina / Sueldos o Gastos Fijos)
  category: TreasuryCommitmentCategory;
  dueDate: string; // Fecha límite YYYY-MM-DD
  amountUSD: number; // Saldo pendiente por pagar en USD (se reduce con vales/adelantos)
  originalAmountUSD?: number; // Monto base original antes de descontar vales/adelantos
  advancesTotalUSD?: number; // Total acumulado descontado mediante vales/adelantos de sueldo
  bcvRate: number;
  amountBs: number;
  paymentCurrency?: TreasuryCommitmentPaymentCurrency; // 'EFECTIVO_USD' | 'BS'
  exchangeRateType?: TreasuryCommitmentRateType; // 'BCV' | 'EURO' | 'USDT' (cuando es en Bs)
  appliedExchangeRate?: number; // Tasa en Bs usada (BCV, Euro o USDT)
  reservedUSD?: number; // Monto apartado para cobertura
  isPaid: boolean;
  paidByAdvances?: boolean; // True si quedó liquidado automáticamente en $0 por vales de sueldo
  paidAt?: string;
  paidAccountId?: string;
  paidAccountName?: string;
  linkedPurchaseOrderId?: string;
  isRecurringMonthly?: boolean;
  recurrenceFrequency?: TreasuryCommitmentRecurrence; // 'UNICO' | 'SEMANAL' | 'QUINCENAL' | 'MENSUAL'
  recurrenceMode?: TreasuryCommitmentRecurrenceMode; // 'PROGRESIVO' | 'MES_COMPLETO'
  recurrenceGroupId?: string; // Identificador de serie recurrente
  recurrenceDayOfWeek?: number; // 0=Dom .. 6=Sáb para pagos semanales
  recurrenceActive?: boolean; // Permite pausar o mantener activa la generación automática
  isAutoGenerated?: boolean; // True si fue creado automáticamente por su regla recurrente
  isAutoPosCharge?: boolean; // True para cargos bancarios automáticos de POS Banesco (ej. SERV MTTO POSNATIVA)
  autoDeductOnOpen?: boolean; // True para descontar automáticamente al cargar/abrir la app o al corte
  autoDeductAccountId?: string; // Cuenta bancaria vinculada al débito automático
  autoDeductAccountName?: string; // Nombre descriptivo de la cuenta vinculada
  autoDeductMode?: TreasuryAutoDeductMode; // 'AUTO_DEDUCT' descontar directo | 'PENDIENTE_CONCILIAR' avisar primero
  isFixedBsAmount?: boolean; // True si el monto es fijo en Bs. en lugar de indexado en USD a tasa BCV
  fixedAmountBs?: number; // Monto fijo en Bs. cuando isFixedBsAmount === true
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type TreasuryMovementType = 'INGRESO' | 'GASTO' | 'PAGO_PLANIFICADO';

export type TreasurySettlementStatus = 'ACREDITADO' | 'PENDIENTE';

export interface TreasuryMovement {
  id: string;
  movementNumber: string; // MOV-2026-0001
  date: string; // YYYY-MM-DD
  type: TreasuryMovementType;
  accountId: string;
  accountName: string;
  accountGroup: TreasuryAccountGroup;
  category: string;
  description: string;
  amountUSD: number;
  bcvRate: number;
  amountBs: number;
  reference?: string;
  commitmentId?: string;
  expenseId?: string;
  saleId?: string;
  saleInvoiceNumber?: string;
  salaryAdvanceCommitmentId?: string; // Compromiso de sueldo/gasto fijo descontado por vale
  salaryAdvanceAppliedUSD?: number; // Monto USD descontado al compromiso por este vale
  debtId?: string; // ID de la deuda vinculada cuando es un abono o pago de deuda
  purchaseOrderId?: string; // ID de la orden de compra vinculada al abono
  purchasePaymentId?: string; // ID del abono específico dentro de la orden de compra
  linkedMovementId?: string; // ID del movimiento hermano (ej. compra de USDT o transferencia entre cuentas)
  transferGroupId?: string; // ID compartido por todos los movimientos de una transferencia (salida, ingreso y comisión bancaria)
  settlementStatus?: TreasurySettlementStatus; // 'PENDIENTE' para ventas por Punto de Venta SMCC Banesco que acreditan al día siguiente 7:00 AM VET
  scheduledSettlementAt?: string; // Fecha/hora ISO programada de acreditación (día siguiente 7:00 AM VET)
  settledAt?: string; // Fecha/hora ISO en la que se acreditó definitivamente en Tesorería
  isPersonalMovement?: boolean; // True si pertenece a la Cuenta Personal del dueño (no al flujo de caja del negocio)
  personalMovementKind?:
    | 'NOMINA_RECIBIDA'
    | 'VALE_RECIBIDO'
    | 'PRESTAMO_A_NEGOCIO'
    | 'COBRO_DEUDA_NEGOCIO'
    | 'INGRESO_PERSONAL'
    | 'RETIRO_PERSONAL';
  incomeSource?: string; // Origen especificado para ingresos personales (ej. Otro negocio, Freelance, Alquiler)
  linkedValeExpenseId?: string; // ID del gasto (vale) en BusinessExpense vinculado a este ingreso personal
  linkedValeMovementId?: string; // ID del movimiento de vale en Tesorería del negocio vinculado
  linkedDebtId?: string; // ID de la deuda del negocio generada o saldada por este movimiento personal
  counterpartyAccountId?: string; // ID de la cuenta de contrapartida (ej. cuenta del negocio desde/hacia donde vino o fue el dinero)
  counterpartyAccountName?: string; // Nombre descriptivo de la cuenta de contrapartida
  movementOrigin?: 'AUTO_POS' | string; // Etiqueta de origen (ej. 'AUTO_POS' para cargos automáticos de punto de venta)
  reconciliationStatus?: TreasuryReconciliationStatus; // Estado de conciliación bancaria en Bs.
  reconciledAt?: string; // Fecha/hora ISO en la que se concilió el monto exacto en Bs.
  reconciledOriginalBs?: number; // Monto estimado original en Bs. antes de conciliar
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export const DEFAULT_DEBT_CATEGORIES: string[] = [
  'Préstamo Bancario',
  'Proveedores / Mercancía',
  'Socios / Capital',
  'Alquiler / Local',
  'Impuestos / Seniat',
  'Servicios Atrasados',
  'Equipos / Financiamiento',
  'Otras Deudas',
];

export type DebtPriority = 'ALTA' | 'MEDIA' | 'BAJA';
export type DebtStatus = 'ACTIVA' | 'EN_PLAN' | 'PAGADA';
export type DebtPaymentStrategy = 'CUOTAS_IGUALES' | 'PAGO_UNICO' | 'FLEXIBLE';
export type DebtPaymentFrequency = 'SEMANAL' | 'QUINCENAL' | 'MENSUAL' | 'UNICO';

export interface DebtInstallment {
  id: string;
  number: number; // Cuota #1, #2, ...
  dueDate: string; // YYYY-MM-DD
  amountUSD: number;
  paidAmountUSD?: number; // Monto abonado a esta cuota (soporta abonos parciales/libres)
  status: 'PENDIENTE' | 'PAGADA';
  paidAt?: string;
  paidAccountId?: string;
  paidAccountName?: string;
  reference?: string;
  notes?: string;
  linkedCommitmentId?: string; // Si fue agendada en Planificación de Pagos
}

export interface DebtPaymentPlan {
  strategy: DebtPaymentStrategy;
  frequency: DebtPaymentFrequency;
  installmentsCount: number;
  installmentAmountUSD?: number; // Monto deseado por cuota en USD
  calculationMode?: 'BY_AMOUNT' | 'BY_COUNT'; // Si el usuario definió el monto por cuota o el número de cuotas
  startDate: string; // YYYY-MM-DD
  estimatedEndDate?: string; // YYYY-MM-DD fecha calculada de finalización
  paymentWeekdays?: number[]; // Días de la semana (0=Dom..6=Sáb) cuando es SEMANAL
  biweeklyMode?: 'FIXED_DAYS' | 'EVERY_15_DAYS'; // Modalidad cuando es QUINCENAL
  biweeklyDays?: [number, number]; // Ej: [15, 30] o [1, 15]
  monthlyDay?: number; // Día del mes (1..31) cuando es MENSUAL
  preferredAccountId?: string;
  preferredAccountName?: string;
  paymentCurrency: TreasuryCommitmentPaymentCurrency; // 'EFECTIVO_USD' | 'BS'
  exchangeRateType?: TreasuryCommitmentRateType; // 'BCV' | 'EURO' | 'USDT'
  appliedExchangeRate?: number;
  installments: DebtInstallment[];
  notes?: string;
  updatedAt?: string;
}

export interface DebtPaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amountUSD: number;
  amountBs: number;
  bcvRate: number;
  inputCurrency?: 'USD' | 'BS' | 'USDT';
  accountId: string;
  accountName: string;
  reference?: string;
  notes?: string;
  installmentId?: string;
  installmentNumber?: number;
  treasuryMovementId?: string;
  expenseId?: string;
  personalMovementId?: string;
  createdAt: string;
}

export interface TreasuryDebt {
  id: string;
  debtNumber: string; // DEU-2026-0001
  title: string; // Concepto de la deuda
  creditor: string; // Acreedor (banco, persona, proveedor)
  category: string; // Categoría editable
  priority: DebtPriority;
  totalAmountUSD: number; // Monto total original de la deuda
  paidAmountUSD: number; // Total abonado/pagado acumulado
  remainingAmountUSD: number; // Saldo pendiente por pagar
  status: DebtStatus; // 'ACTIVA' | 'EN_PLAN' | 'PAGADA'
  startDate: string; // Fecha en que se adquirió/registró YYYY-MM-DD
  dueDate?: string; // Fecha límite objetivo YYYY-MM-DD
  paymentPlan?: DebtPaymentPlan;
  payments: DebtPaymentRecord[];
  isPersonalOwnerLoan?: boolean; // True si la deuda nació de un pago del negocio cubierto con Cuenta Personal del dueño
  linkedPersonalAccountId?: string; // Cuenta personal que cubrió el gasto y recibirá el abono cuando se salde
  linkedPersonalAccountName?: string; // Nombre de la cuenta personal acreedora
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type OpenAccountStatus = 'ABIERTA' | 'CERRADA';

export interface OpenAccountItem extends SaleItem {
  entryId: string;
  addedAt: string; // ISO timestamp when customer/mechanic picked up this part
  note?: string;
}

export interface OpenAccount {
  id: string;
  accountNumber: string; // e.g., CTA-2026-0001
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerDocument?: string;
  workshopName?: string; // Taller vecino donde arreglan la motocicleta
  motorcycleInfo?: string; // Modelo / placa / color de la motocicleta
  notes?: string;
  items: OpenAccountItem[];
  subtotal: number; // Acumulado actual en USD
  bcvRate: number;
  status: OpenAccountStatus;
  openedAt: string; // ISO date
  updatedAt: string; // ISO date
  settledAt?: string;
  settledSaleId?: string;
  settledInvoiceNumber?: string;
}

export type AdminTaskCategory =
  | 'ENVIOS'
  | 'COMPRAR_MATERIALES'
  | 'REPUESTOS'
  | 'TALLER'
  | 'COBRANZAS'
  | 'ADMINISTRATIVO'
  | 'OTROS'
  | (string & {});

export const DEFAULT_ADMIN_TASK_CATEGORIES: Array<{ id: AdminTaskCategory; label: string }> = [
  { id: 'ENVIOS', label: 'Envíos / Encomiendas' },
  { id: 'COMPRAR_MATERIALES', label: 'Comprar Materiales' },
  { id: 'REPUESTOS', label: 'Repuestos / Entregas' },
  { id: 'TALLER', label: 'Taller / Tapicería' },
  { id: 'COBRANZAS', label: 'Cobranzas / Pagos' },
  { id: 'ADMINISTRATIVO', label: 'Administrativo' },
  { id: 'OTROS', label: 'Otros' },
];

export type AdminTaskPriority = 'ALTA' | 'MEDIA' | 'BAJA';
export type AdminTaskStatus = 'PENDIENTE' | 'REALIZADA';

export interface AdminTask {
  id: string;
  title: string;
  description?: string;
  category: AdminTaskCategory;
  priority: AdminTaskPriority;
  assignedWorkerId?: string;
  assignedUserId?: string; // ID de usuario EMPLEADO vinculado para notificaciones en pantalla y métricas
  assignedWorkerName: string;
  assignedWorkerPhone?: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm (24h)
  status: AdminTaskStatus;
  reminderMinutesBefore: number; // Por defecto 5 minutos antes
  assignedNotifiedAt?: string; // ISO cuando se notificó al trabajador
  preReminderSentAt?: string; // ISO cuando se envió/disparó recordatorio 5 min antes
  completedAt?: string; // ISO cuando se marcó como realizada
  completedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AttendancePunctualityStatus = 'PUNTUAL' | 'TARDE' | 'AUSENTE' | 'PERMISO';

export interface StaffAttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  userPosition?: string;
  date: string; // YYYY-MM-DD (fecha local)
  scheduledStartTime: string; // HH:mm
  scheduledEndTime?: string; // HH:mm
  checkInAt?: string; // ISO timestamp
  checkInTime?: string; // HH:mm (24h)
  checkOutAt?: string; // ISO timestamp
  checkOutTime?: string; // HH:mm (24h)
  punctualityStatus: AttendancePunctualityStatus;
  minutesLate: number; // 0 si puntual, >0 si llegó tarde
  lateHours?: number; // Horas tarde decimales (minutesLate / 60)
  hourlyRateUSD?: number; // Tarifa por hora en USD aplicada al calcular el descuento
  deductionUSD?: number; // Descuento en USD por llegada tarde
  deductionBs?: number; // Descuento equivalente en Bs. a tasa BCV
  deductionExcused?: boolean; // Si true, el admin exoneró el descuento (llegada justificada)
  payrollSettled?: boolean; // Si true, ya se descontó en un pago semanal
  payrollSettledAt?: string; // ISO cuando se liquidó en nómina semanal
  payrollWeekStart?: string; // YYYY-MM-DD (lunes) de la semana en que se liquidó
  workedMinutes?: number; // Minutos laborados entre llegada y salida
  checkInSource: 'AUTO_LOGIN' | 'MANUAL_STAFF' | 'ADMIN';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type StaffNotificationType =
  | 'TAREA_ASIGNADA'
  | 'RECORDATORIO_TAREA'
  | 'MENSAJE_ADMIN'
  | 'META_VENTA'
  | 'PAGO_SEMANAL'
  | 'SISTEMA';

export type StaffNotificationPriority = 'INFO' | 'IMPORTANTE' | 'URGENTE';

export interface StaffNotification {
  id: string;
  recipientUserId: string;
  recipientUserName: string;
  senderUserId?: string;
  senderName: string;
  title: string;
  message: string;
  type: StaffNotificationType;
  priority: StaffNotificationPriority;
  relatedTaskId?: string;
  relatedView?: AdminModuleId;
  readAt?: string; // ISO timestamp cuando el trabajador la leyó
  createdAt: string;
}

// --- Sistema de Escandallo, Costeo de Insumos y Producción de Forros por Lote ---

// 1. Catálogo de Insumos (Actualizas el precio aquí y recalcula todos los forros)
export type InsumoUnidad = 'metro' | 'cono' | 'unidad';
export type InsumoCategoria = 'semicuero' | 'hilo' | 'vivo' | 'elastico' | 'empaque' | 'otro';

export interface Insumo {
  id: string;
  nombre: string; // Ej: "Semicuero Negro Antideslizante", "Hilo Nylon #40"
  unidad: InsumoUnidad;
  rendimientoPorUnidad: number; // Ej: 1 para metro, 1500 para cono de hilo
  costoUnitarioUSD: number;
  categoria?: InsumoCategoria; // Clasificación: semicuero, hilo, vivo, elastico, empaque, otro
  stockDisponible?: number; // Existencia actual en unidades de consumo (metros o unidades)
  stockMinimo?: number; // Umbral de alerta de reposición en unidades de consumo
  proveedor?: string; // Proveedor o referencia opcional
  imagenUrl?: string; // URL de foto de referencia del insumo (semicuero, hilo, vivo, etc.)
  createdAt?: string;
  updatedAt?: string;
}

export interface FichaForroMaterial {
  insumoId: string;
  cantidadNeta: number; // Ej: 0.35 metros de semicuero, 18 metros de hilo
  porcentajeMerma: number; // Ej: 10 (para 10%)
}

// 2. Ficha Técnica / Escandallo por Modelo de Moto
export interface FichaForro {
  id: string;
  modeloMoto: string; // Ej: "Bera SBR 150", "Empire TX 200 Bicolor"
  materiales: FichaForroMaterial[];
  pagoCorteUSD: number;
  pagoCosturaUSD: number;
  costoIndirectoUSD: number;
  costoTotalCalculadoUSD: number; // Campo calculado automáticamente
  margenGananciaPct?: number; // Margen de ganancia deseado sobre precio de venta (ej: 45%)
  precioVentaSugeridoUSD?: number; // Precio sugerido calculado o personalizado en USD
  productoInventarioId?: string; // Producto terminado vinculado en el inventario de la tienda
  notas?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrdenFabricacionInsumoDescontado {
  insumoId: string;
  nombre: string;
  cantidadDescontada: number;
  unidadConsumo: string;
}

// 3. Orden de Producción (Cuando fabricas un lote)
export interface OrdenFabricacion {
  id: string;
  fecha: string;
  fichaForroId: string;
  cantidadFabricada: number;
  cortadorNombre: string;
  costureroNombre: string;
  costoTotalLoteUSD: number;
  cortadorId?: string;
  costureroId?: string;
  modeloMotoSnapshot?: string;
  costoUnitarioSnapshotUSD?: number;
  pagoCorteTotalUSD?: number;
  pagoCosturaTotalUSD?: number;
  syncCommissions?: boolean;
  materiaPrimaDescontada?: boolean;
  insumosDescontados?: OrdenFabricacionInsumoDescontado[];
  productoInventarioId?: string;
  productoNombreSnapshot?: string;
  inventarioProductosSumado?: boolean;
  notas?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function getInsumoCostoPorConsumoUSD(
  insumo: Pick<Insumo, 'costoUnitarioUSD' | 'rendimientoPorUnidad'>
): number {
  const costo = Math.max(0, Number(insumo.costoUnitarioUSD) || 0);
  const rendimiento = Number(insumo.rendimientoPorUnidad) || 1;
  return rendimiento > 0 ? costo / rendimiento : costo;
}

export function getInsumoConsumoUnitLabel(insumo: Pick<Insumo, 'unidad' | 'rendimientoPorUnidad'>): string {
  if (insumo.unidad === 'metro') return 'm';
  if (insumo.unidad === 'cono') return insumo.rendimientoPorUnidad > 1 ? 'm' : 'cono';
  return 'ud';
}

export function calculateSuggestedSalePriceFromMargin(
  costoUSD: number,
  margenGananciaPct: number
): number {
  const safeCost = Math.max(0, Number(costoUSD) || 0);
  if (safeCost <= 0) return 0;
  const clampedMargin = Math.min(95, Math.max(0, Number(margenGananciaPct) || 0));
  if (clampedMargin <= 0) return Math.round(safeCost * 100) / 100;
  const suggested = safeCost / (1 - clampedMargin / 100);
  return Math.round(suggested * 100) / 100;
}

export interface FichaForroMaterialBreakdownLine {
  insumoId: string;
  insumoNombre: string;
  categoria: InsumoCategoria;
  unidad: InsumoUnidad;
  consumoUnitLabel: string;
  cantidadNeta: number;
  porcentajeMerma: number;
  cantidadBruta: number;
  costoPorConsumoUSD: number;
  costoLineaUSD: number;
  missingInsumo: boolean;
}

export interface FichaForroBreakdown {
  lines: FichaForroMaterialBreakdownLine[];
  costoMaterialesUSD: number;
  pagoCorteUSD: number;
  pagoCosturaUSD: number;
  costoIndirectoUSD: number;
  costoTotalCalculadoUSD: number;
  pctMateriales: number;
  pctCorte: number;
  pctCostura: number;
  pctIndirecto: number;
}

export function calculateFichaForroBreakdown(
  ficha: Pick<FichaForro, 'materiales' | 'pagoCorteUSD' | 'pagoCosturaUSD' | 'costoIndirectoUSD'>,
  insumos: Insumo[]
): FichaForroBreakdown {
  const insumoMap = new Map<string, Insumo>(insumos.map((i) => [i.id, i]));
  const lines: FichaForroMaterialBreakdownLine[] = (ficha.materiales || []).map((mat) => {
    const insumo = insumoMap.get(mat.insumoId);
    const cantidadNeta = Math.max(0, Number(mat.cantidadNeta) || 0);
    const porcentajeMerma = Math.max(0, Number(mat.porcentajeMerma) || 0);
    const cantidadBruta = cantidadNeta * (1 + porcentajeMerma / 100);
    const costoPorConsumoUSD = insumo ? getInsumoCostoPorConsumoUSD(insumo) : 0;
    const costoLineaUSD = cantidadBruta * costoPorConsumoUSD;
    return {
      insumoId: mat.insumoId,
      insumoNombre: insumo?.nombre || 'Insumo eliminado',
      categoria: insumo?.categoria || 'otro',
      unidad: insumo?.unidad || 'unidad',
      consumoUnitLabel: insumo ? getInsumoConsumoUnitLabel(insumo) : 'ud',
      cantidadNeta,
      porcentajeMerma,
      cantidadBruta,
      costoPorConsumoUSD,
      costoLineaUSD,
      missingInsumo: !insumo,
    };
  });

  const rawMateriales = lines.reduce((sum, l) => sum + l.costoLineaUSD, 0);
  const costoMaterialesUSD = Math.round(rawMateriales * 100) / 100;
  const pagoCorteUSD = Math.max(0, Math.round((Number(ficha.pagoCorteUSD) || 0) * 100) / 100);
  const pagoCosturaUSD = Math.max(0, Math.round((Number(ficha.pagoCosturaUSD) || 0) * 100) / 100);
  const costoIndirectoUSD = Math.max(0, Math.round((Number(ficha.costoIndirectoUSD) || 0) * 100) / 100);
  const rawTotal = rawMateriales + pagoCorteUSD + pagoCosturaUSD + costoIndirectoUSD;
  const costoTotalCalculadoUSD = Math.round(rawTotal * 100) / 100;

  const pct = (part: number) =>
    rawTotal > 0 ? Math.round((part / rawTotal) * 1000) / 10 : 0;

  return {
    lines,
    costoMaterialesUSD,
    pagoCorteUSD,
    pagoCosturaUSD,
    costoIndirectoUSD,
    costoTotalCalculadoUSD,
    pctMateriales: pct(rawMateriales),
    pctCorte: pct(pagoCorteUSD),
    pctCostura: pct(pagoCosturaUSD),
    pctIndirecto: pct(costoIndirectoUSD),
  };
}

export function recalculateFichaForroCost(ficha: FichaForro, insumos: Insumo[]): FichaForro {
  const { costoTotalCalculadoUSD } = calculateFichaForroBreakdown(ficha, insumos);
  const nextSuggestedPrice =
    typeof ficha.margenGananciaPct === 'number' && ficha.margenGananciaPct > 0
      ? calculateSuggestedSalePriceFromMargin(costoTotalCalculadoUSD, ficha.margenGananciaPct)
      : ficha.precioVentaSugeridoUSD;

  const costUnchanged = Math.abs((ficha.costoTotalCalculadoUSD || 0) - costoTotalCalculadoUSD) < 0.001;
  const priceUnchanged =
    nextSuggestedPrice === ficha.precioVentaSugeridoUSD ||
    (typeof nextSuggestedPrice === 'number' &&
      typeof ficha.precioVentaSugeridoUSD === 'number' &&
      Math.abs(nextSuggestedPrice - ficha.precioVentaSugeridoUSD) < 0.001);

  if (costUnchanged && priceUnchanged) {
    return ficha;
  }

  return {
    ...ficha,
    costoTotalCalculadoUSD,
    ...(nextSuggestedPrice !== undefined ? { precioVentaSugeridoUSD: nextSuggestedPrice } : {}),
  };
}




