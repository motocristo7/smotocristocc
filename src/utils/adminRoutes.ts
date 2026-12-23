/**
 * Independent hash-based routing helpers for every administrative module.
 *
 * Canonical hashes:
 *  #resumen        -> admin_dashboard
 *  #tareas         -> admin_tareas
 *  #pos            -> admin_pos
 *  #ventas         -> admin_ventas
 *  #creditos       -> admin_cuentas_cobrar
 *  #compras        -> admin_compras
 *  #gastos         -> admin_gastos
 *  #tesoreria      -> admin_tesoreria
 *  #rentabilidad   -> admin_rentabilidad
 *  #inventario     -> admin_inventario
 *  #mayor          -> admin_mayorista
 *  #taller         -> admin_taller
 *  #tapiceria      -> admin_tapiceria
 *  #comisiones     -> admin_comisiones
 *  #pedidos        -> admin_pedidos
 *  #clientes       -> admin_clientes
 *  #equipo         -> admin_usuarios
 *  #ajustes        -> admin_ajustes
 */

export type AdminRouteView =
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
  | 'admin_usuarios'
  | 'admin_ajustes';

export const ADMIN_VIEW_TO_HASH: Record<AdminRouteView, string> = {
  admin_dashboard: 'resumen',
  admin_tareas: 'tareas',
  admin_pos: 'pos',
  admin_ventas: 'ventas',
  admin_cuentas_cobrar: 'creditos',
  admin_compras: 'compras',
  admin_gastos: 'gastos',
  admin_tesoreria: 'tesoreria',
  admin_rentabilidad: 'rentabilidad',
  admin_inventario: 'inventario',
  admin_mayorista: 'mayor',
  admin_taller: 'taller',
  admin_tapiceria: 'tapiceria',
  admin_comisiones: 'comisiones',
  admin_pedidos: 'pedidos',
  admin_clientes: 'clientes',
  admin_usuarios: 'equipo',
  admin_ajustes: 'ajustes',
};

const HASH_ALIAS_TO_VIEW: Record<string, AdminRouteView> = {
  // Dashboard / Resumen
  resumen: 'admin_dashboard',
  dashboard: 'admin_dashboard',
  admin: 'admin_dashboard',
  inicio: 'admin_dashboard',
  panel: 'admin_dashboard',

  // Tareas
  tareas: 'admin_tareas',
  pendientes: 'admin_tareas',

  // Punto de venta
  pos: 'admin_pos',
  puntodeventa: 'admin_pos',
  'punto-de-venta': 'admin_pos',
  caja: 'admin_pos',

  // Ventas
  ventas: 'admin_ventas',

  // Cuentas por cobrar / Créditos
  creditos: 'admin_cuentas_cobrar',
  credito: 'admin_cuentas_cobrar',
  'cuentas-cobrar': 'admin_cuentas_cobrar',
  'cuentas-por-cobrar': 'admin_cuentas_cobrar',
  cuentascobrar: 'admin_cuentas_cobrar',
  'por-cobrar': 'admin_cuentas_cobrar',
  cxc: 'admin_cuentas_cobrar',

  // Compras
  compras: 'admin_compras',
  compra: 'admin_compras',
  'ordenes-compra': 'admin_compras',
  'ordenes-de-compra': 'admin_compras',
  ordenesdecompra: 'admin_compras',
  proveedores: 'admin_compras',

  // Gastos
  gastos: 'admin_gastos',
  gasto: 'admin_gastos',

  // Tesorería
  tesoreria: 'admin_tesoreria',
  finanzas: 'admin_tesoreria',

  // Rentabilidad
  rentabilidad: 'admin_rentabilidad',

  // Inventario
  inventario: 'admin_inventario',
  repuestos: 'admin_inventario',
  stock: 'admin_inventario',

  // Precios al mayor
  mayor: 'admin_mayorista',
  mayorista: 'admin_mayorista',
  'precios-mayor': 'admin_mayorista',
  'precios-al-mayor': 'admin_mayorista',

  // Taller de mecánica
  taller: 'admin_taller',
  mecanica: 'admin_taller',

  // Tapicería de asientos
  tapiceria: 'admin_tapiceria',
  asientos: 'admin_tapiceria',

  // Comisiones
  comisiones: 'admin_comisiones',
  comision: 'admin_comisiones',

  // Pedidos online
  pedidos: 'admin_pedidos',
  pedido: 'admin_pedidos',

  // Clientes
  clientes: 'admin_clientes',
  cliente: 'admin_clientes',

  // Equipo y usuarios
  equipo: 'admin_usuarios',
  usuarios: 'admin_usuarios',
  personal: 'admin_usuarios',
  reportes: 'admin_usuarios',

  // Ajustes
  ajustes: 'admin_ajustes',
  configuracion: 'admin_ajustes',
  config: 'admin_ajustes',
  bcv: 'admin_ajustes',
};

/**
 * Normalizes a URL hash like "#Créditos?tab=1", "#/pos/", or "inventario" into
 * a clean lowercase ASCII slug ("creditos", "pos", "inventario").
 */
export function normalizeHashSlug(rawHash: string): string {
  if (!rawHash) return '';
  let slug = rawHash.trim();
  // Strip leading '#' and '/'
  slug = slug.replace(/^[#/]+/, '');
  // Drop query segment inside hash (e.g. #pos?foo=bar)
  const qIdx = slug.indexOf('?');
  if (qIdx >= 0) slug = slug.slice(0, qIdx);
  // Keep only the first path segment inside hash (e.g. #admin/pos -> handle below)
  slug = slug.replace(/\/+$/, '');
  // Strip diacritics and lowercase
  slug = slug
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Handle nested "#admin/<module>" forms gracefully
  if (slug.startsWith('admin/')) {
    slug = slug.slice('admin/'.length).replace(/^\/+/, '');
  }
  // If user passed e.g. "#admin_pos" directly
  if (slug.startsWith('admin_')) {
    const asView = slug as AdminRouteView;
    if (asView in ADMIN_VIEW_TO_HASH) {
      return ADMIN_VIEW_TO_HASH[asView];
    }
  }
  // Drop any extra sub-path after first slash
  const slashIdx = slug.indexOf('/');
  if (slashIdx >= 0) {
    slug = slug.slice(0, slashIdx);
  }
  return slug.trim();
}

/**
 * Parses a URL hash string into its corresponding admin AppView, or null if the
 * hash does not correspond to an admin module.
 */
export function parseHashToAdminView(rawHash: string): AdminRouteView | null {
  const slug = normalizeHashSlug(rawHash);
  if (!slug) return null;
  return HASH_ALIAS_TO_VIEW[slug] || null;
}

/**
 * Returns true if the provided URL hash targets any administrative module route.
 */
export function isAdminHashRoute(rawHash: string): boolean {
  return parseHashToAdminView(rawHash) !== null;
}

/**
 * Returns the canonical hash string (including leading '#') for an admin view,
 * e.g. getHashForAdminView('admin_pos') === '#pos'. Returns null for non-admin views.
 */
export function getHashForAdminView(view: string): string | null {
  if (view in ADMIN_VIEW_TO_HASH) {
    return `#${ADMIN_VIEW_TO_HASH[view as AdminRouteView]}`;
  }
  return null;
}

/**
 * Builds the next browser URL preserving pathname and search query while setting
 * or clearing the hash fragment.
 */
export function buildUrlWithHash(
  nextHash: string | null,
  pathname = '/',
  search = ''
): string {
  const cleanHash = nextHash
    ? nextHash.startsWith('#')
      ? nextHash
      : `#${nextHash}`
    : '';
  return `${pathname}${search}${cleanHash}`;
}
