/**
 * Hash-based filter synchronization helpers for the public storefront catalog.
 *
 * Examples:
 *  #catalogo?categoria=frenos
 *  #catalogo?buscar=bujia
 *  #catalogo?marca=bera
 *  #catalogo?categoria=cauchos&marca=empire
 *  #catalogo?modelo=bera-sbr&orden=precio_asc
 */

export type CatalogSortOption = 'nombre' | 'precio_asc' | 'precio_desc';

export interface CatalogHashFilters {
  category: string; // 'all' or category name/slug
  model: string; // 'all' or model category name/slug
  brand: string; // 'all' or brand name/slug
  search: string; // '' or search query
  sort: CatalogSortOption; // default 'nombre'
  wholesale: boolean; // true when shoppingMode === 'wholesale'
  onlyWholesale: boolean; // true when onlyWholesaleProducts === true
}

export const DEFAULT_CATALOG_FILTERS: CatalogHashFilters = {
  category: 'all',
  model: 'all',
  brand: 'all',
  search: '',
  sort: 'nombre',
  wholesale: false,
  onlyWholesale: false,
};

/**
 * Normalizes a string for case- and accent-insensitive comparisons.
 */
export function normalizeCatalogValue(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a filter value for readable URL hash params (e.g. "Frenos" -> "frenos",
 * "Bera SBR" -> "bera sbr" encoded cleanly, keeping diacritics stripped for easy sharing).
 */
function formatSlugParam(value: string): string {
  return normalizeCatalogValue(value);
}

/**
 * Checks whether a raw window.location.hash points to the public catalog
 * (#catalogo, #catalogo?..., #tienda, #tienda?...).
 */
export function isCatalogHashRoute(rawHash: string): boolean {
  if (!rawHash) return false;
  const cleaned = rawHash.trim().replace(/^[#/]+/, '');
  const base = cleaned.split('?')[0].replace(/\/+$/, '').toLowerCase();
  return base === 'catalogo' || base === 'tienda' || base === 'mercadomotocc';
}

/**
 * Parses a catalog hash string like "#catalogo?categoria=cauchos&marca=empire"
 * into normalized filter values. Returns null when the hash is not a catalog route.
 */
export function parseCatalogHash(rawHash: string): CatalogHashFilters | null {
  if (!isCatalogHashRoute(rawHash)) return null;

  const cleaned = rawHash.trim().replace(/^[#/]+/, '');
  const qIdx = cleaned.indexOf('?');
  if (qIdx < 0) {
    return { ...DEFAULT_CATALOG_FILTERS };
  }

  const queryString = cleaned.slice(qIdx + 1);
  const params = new URLSearchParams(queryString);

  const rawCategory =
    params.get('categoria') || params.get('category') || params.get('cat') || '';
  const rawModel = params.get('modelo') || params.get('model') || '';
  const rawBrand = params.get('marca') || params.get('brand') || '';
  const rawSearch =
    params.get('buscar') || params.get('busqueda') || params.get('q') || params.get('search') || '';
  const rawSort = (params.get('orden') || params.get('sort') || '').toLowerCase().trim();
  const rawWholesale = (params.get('mayor') || params.get('mayorista') || '').toLowerCase().trim();

  let sort: CatalogSortOption = 'nombre';
  if (
    rawSort === 'precio_asc' ||
    rawSort === 'menor_precio' ||
    rawSort === 'precio-asc' ||
    rawSort === 'asc'
  ) {
    sort = 'precio_asc';
  } else if (
    rawSort === 'precio_desc' ||
    rawSort === 'mayor_precio' ||
    rawSort === 'precio-desc' ||
    rawSort === 'desc'
  ) {
    sort = 'precio_desc';
  }

  const onlyWholesale = rawWholesale === 'solo' || rawWholesale === 'only';
  const wholesale =
    onlyWholesale || rawWholesale === '1' || rawWholesale === 'true' || rawWholesale === 'si';

  return {
    category: rawCategory.trim() || 'all',
    model: rawModel.trim() || 'all',
    brand: rawBrand.trim() || 'all',
    search: rawSearch.trim(),
    sort,
    wholesale,
    onlyWholesale,
  };
}

/**
 * Resolves a URL parameter value (e.g. "frenos", "bera") against a list of
 * canonical catalog display options (e.g. ["Frenos", "Cauchos"], ["Bera", "Empire"]).
 * Falls back to the raw value if no match is found yet (e.g. while products load).
 */
export function resolveCatalogOption(rawValue: string, options: string[]): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'all' || trimmed.toLowerCase() === 'todos') {
    return 'all';
  }
  const needle = normalizeCatalogValue(trimmed);
  const needleCompact = needle.replace(/[-_]/g, ' ');

  for (const opt of options) {
    const normOpt = normalizeCatalogValue(opt);
    if (normOpt === needle || normOpt === needleCompact) {
      return opt;
    }
  }
  // Secondary match ignoring spaces/hyphens (e.g. "bera-sbr" <-> "Bera SBR")
  const needleNoSep = needle.replace(/[\s_-]+/g, '');
  if (needleNoSep) {
    for (const opt of options) {
      const optNoSep = normalizeCatalogValue(opt).replace(/[\s_-]+/g, '');
      if (optNoSep === needleNoSep) {
        return opt;
      }
    }
  }
  return trimmed;
}

/**
 * Builds the canonical `#catalogo?...` hash string for the current filters.
 * Returns an empty string when all filters are at their defaults so clearing
 * filters produces a clean URL without clutter.
 */
export function buildCatalogHash(filters: Partial<CatalogHashFilters>): string {
  const params = new URLSearchParams();

  if (filters.category && filters.category !== 'all') {
    params.set('categoria', formatSlugParam(filters.category));
  }
  if (filters.brand && filters.brand !== 'all') {
    params.set('marca', formatSlugParam(filters.brand));
  }
  if (filters.model && filters.model !== 'all') {
    params.set('modelo', formatSlugParam(filters.model));
  }
  if (filters.search && filters.search.trim()) {
    params.set('buscar', filters.search.trim());
  }
  if (filters.sort && filters.sort !== 'nombre') {
    params.set('orden', filters.sort);
  }
  if (filters.onlyWholesale) {
    params.set('mayor', 'solo');
  } else if (filters.wholesale) {
    params.set('mayor', '1');
  }

  const query = params.toString();
  return query ? `#catalogo?${query}` : '';
}

/**
 * Builds a clean, full shareable URL for the current catalog filters
 * (always using `#catalogo` even when no filters are active so sharing opens
 * straight to the catalog view).
 */
export function buildShareableCatalogUrl(
  baseHref: string,
  filters: Partial<CatalogHashFilters>
): string {
  const hash = buildCatalogHash(filters) || '#catalogo';
  try {
    const parsed = new URL(baseHref);
    // Keep only pathname (and drop transient product modal query params if any)
    parsed.searchParams.delete('repuesto');
    parsed.searchParams.delete('producto');
    parsed.searchParams.delete('item');
    parsed.searchParams.delete('sku');
    parsed.searchParams.delete('p');
    const search = parsed.searchParams.toString();
    return `${parsed.origin}${parsed.pathname}${search ? `?${search}` : ''}${hash}`;
  } catch {
    return `${baseHref.split('#')[0]}${hash}`;
  }
}

/**
 * Returns true if any catalog filter (or non-default sort/wholesale mode) is active.
 */
export function hasAnyCatalogFilter(filters: Partial<CatalogHashFilters>): boolean {
  return Boolean(
    (filters.category && filters.category !== 'all') ||
      (filters.model && filters.model !== 'all') ||
      (filters.brand && filters.brand !== 'all') ||
      (filters.search && filters.search.trim()) ||
      (filters.sort && filters.sort !== 'nombre') ||
      filters.wholesale ||
      filters.onlyWholesale
  );
}
