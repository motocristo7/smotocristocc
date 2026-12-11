/**
 * Servicio para sincronización automática en tiempo real con la tasa oficial
 * del Banco Central de Venezuela (BCV).
 *
 * - Fuente primaria: Backend /api/bcv y stream SSE /api/bcv/stream
 *   (consulta directa en vivo a https://www.bcv.org.ve/ #dolar y Fecha Valor).
 *   Al publicarse la tasa del día siguiente (final de la tarde o fin de semana para el lunes),
 *   el servidor la detecta y la empuja de inmediato a todos los navegadores conectados.
 * - Fuente secundaria (solo respaldo si bcv.org.ve falla): Mirror oficial DolarApi,
 *   protegido por comparación de Fecha Valor para nunca retroceder a una tasa anterior.
 */

export interface BcvSyncResult {
  success: boolean;
  rate: number;
  rawRate?: number;
  date?: string;
  valueDateISO?: string; // YYYY-MM-DD de la Fecha Valor oficial (ej. 2026-12-07)
  source: string;
  timestamp: string;
  isLive?: boolean;
  isDirectOfficial?: boolean;
  error?: string;
}

const SPANISH_MONTHS: Record<string, string> = {
  enero: '01',
  ene: '01',
  febrero: '02',
  feb: '02',
  marzo: '03',
  mar: '03',
  abril: '04',
  abr: '04',
  mayo: '05',
  may: '05',
  junio: '06',
  jun: '06',
  julio: '07',
  jul: '07',
  agosto: '08',
  ago: '08',
  septiembre: '09',
  setiembre: '09',
  sep: '09',
  sept: '09',
  octubre: '10',
  oct: '10',
  noviembre: '11',
  nov: '11',
  diciembre: '12',
  dic: '12',
};

/**
 * Extrae una fecha ISO sortable (YYYY-MM-DD) a partir de una Fecha Valor explícita
 * o de un texto en español como "Lunes, 07 Diciembre 2026", "4 de diciembre de 2026" o "07/12/2026".
 */
export function extractBcvValueDateISO(
  dateText?: string | null,
  explicitISO?: string | null
): string | null {
  if (explicitISO && typeof explicitISO === 'string') {
    const isoMatch = explicitISO.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
  }

  if (!dateText || typeof dateText !== 'string') return null;
  const cleaned = dateText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  // Formato ISO embebido: 2026-12-07
  const directIso = cleaned.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (directIso) {
    return `${directIso[1]}-${directIso[2]}-${directIso[3]}`;
  }

  // Formato español: "lunes, 07 diciembre 2026" o "viernes, 4 de diciembre de 2026"
  const esMatch = cleaned.match(/(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+)?(\d{4})/);
  if (esMatch) {
    const day = esMatch[1].padStart(2, '0');
    const month = SPANISH_MONTHS[esMatch[2]];
    const year = esMatch[3];
    if (month) {
      return `${year}-${month}-${day}`;
    }
  }

  // Formato DD/MM/YYYY
  const slashMatch = cleaned.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    const day = slashMatch[1].padStart(2, '0');
    const month = slashMatch[2].padStart(2, '0');
    const year = slashMatch[3];
    return `${year}-${month}-${day}`;
  }

  return null;
}

export function isDirectBcvSource(source?: string | null): boolean {
  if (!source) return false;
  const lower = source.toLowerCase();
  return lower.includes('bcv.org.ve') && !lower.includes('mirror');
}

function normalizeServerBcvPayload(data: any): BcvSyncResult | null {
  if (!data || !data.success || !data.rate || isNaN(Number(data.rate)) || Number(data.rate) <= 0) {
    return null;
  }
  const parsedRate = Math.round(Number(data.rate) * 100) / 100;
  const source = data.source || 'Banco Central de Venezuela (bcv.org.ve)';
  const dateStr = data.date || 'Tasa Oficial BCV';
  const valueDateISO = extractBcvValueDateISO(dateStr, data.valueDateISO) || undefined;
  const isDirectOfficial =
    typeof data.isDirectOfficial === 'boolean'
      ? data.isDirectOfficial
      : isDirectBcvSource(source);

  return {
    success: true,
    rate: parsedRate,
    rawRate: data.rawRate ? Number(data.rawRate) : parsedRate,
    date: dateStr,
    valueDateISO,
    source,
    timestamp: data.timestamp || new Date().toISOString(),
    isLive: data.isLive !== false,
    isDirectOfficial,
  };
}

export async function fetchOfficialBcvRate(options?: { force?: boolean }): Promise<BcvSyncResult> {
  const forceQuery = options?.force ? '?force=1' : '';
  // Intento 1: Servidor local /api/bcv (scraping directo en vivo de https://www.bcv.org.ve/)
  try {
    const res = await fetch(`/api/bcv${forceQuery}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      const normalized = normalizeServerBcvPayload(data);
      if (normalized) {
        if (normalized.isLive !== false) {
          return normalized;
        }
        // Si el servidor devolvió fallback local (offline), intentar mirror solo si es más reciente
        try {
          const mirrorFallback = await fetchDolarApiOfficialBcv();
          if (mirrorFallback.success && mirrorFallback.rate > 0) {
            const serverIso = normalized.valueDateISO || '';
            const mirrorIso = mirrorFallback.valueDateISO || '';
            // Nunca degradar una Fecha Valor más reciente guardada en BD con un mirror atrasado
            if (!serverIso || (mirrorIso && mirrorIso >= serverIso)) {
              return mirrorFallback;
            }
          }
        } catch {}
        return normalized;
      }
    }
  } catch (err) {
    console.warn('No se pudo conectar con el endpoint local /api/bcv, intentando mirror directo:', err);
  }

  // Intento 2: Mirror oficial DolarApi directo desde el navegador (con soporte CORS)
  return fetchDolarApiOfficialBcv();
}

/**
 * Suscripción en tiempo real (Server-Sent Events) a /api/bcv/stream.
 * En cuanto el servidor detecta un cambio en www.bcv.org.ve (ej. al final de la tarde
 * cuando BCV publica la tasa del día siguiente o del lunes), notifica de inmediato.
 */
export function subscribeLiveBcvUpdates(onUpdate: (result: BcvSyncResult) => void): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let closed = false;
  let es: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    try {
      es = new EventSource('/api/bcv/stream');
      es.onmessage = (event) => {
        if (closed || !event.data) return;
        try {
          const parsed = JSON.parse(event.data);
          const normalized = normalizeServerBcvPayload(parsed);
          if (normalized && normalized.rate > 0) {
            onUpdate(normalized);
          }
        } catch {}
      };
      es.onerror = () => {
        if (es) {
          es.close();
          es = null;
        }
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 15_000);
        }
      };
    } catch {
      // Fallback silencioso al polling periódico si SSE no está disponible
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (es) {
      es.close();
      es = null;
    }
  };
}

async function fetchDolarApiOfficialBcv(): Promise<BcvSyncResult> {
  try {
    const mirrorRes = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (mirrorRes.ok) {
      const mirrorJson = await mirrorRes.json();
      const rateVal = mirrorJson.promedio || mirrorJson.venta || mirrorJson.compra;
      if (rateVal && !isNaN(rateVal)) {
        const roundedRate = Math.round(Number(rateVal) * 100) / 100;
        const valueDateISO = extractBcvValueDateISO(undefined, mirrorJson.fechaActualizacion) || undefined;
        return {
          success: true,
          rate: roundedRate,
          rawRate: Number(rateVal),
          date: mirrorJson.fechaActualizacion
            ? new Date(mirrorJson.fechaActualizacion).toLocaleDateString('es-VE', {
                timeZone: 'America/Caracas',
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })
            : 'Tasa Oficial BCV',
          valueDateISO,
          source: 'Banco Central de Venezuela (BCV vía Mirror)',
          timestamp: new Date().toISOString(),
          isLive: true,
          isDirectOfficial: false,
        };
      }
    }
  } catch (mirrorErr) {
    console.error('Error al consultar mirror oficial de BCV:', mirrorErr);
  }

  return {
    success: false,
    rate: 0,
    source: 'Banco Central de Venezuela (bcv.org.ve)',
    timestamp: new Date().toISOString(),
    isLive: false,
    isDirectOfficial: false,
    error: 'No se pudo contactar los servidores del BCV en este momento.',
  };
}

export async function fetchOfficialEuroBcvRate(): Promise<BcvSyncResult> {
  try {
    const mirrorRes = await fetch('https://ve.dolarapi.com/v1/euros/oficial', {
      headers: { Accept: 'application/json' },
    });
    if (mirrorRes.ok) {
      const mirrorJson = await mirrorRes.json();
      const rateVal = mirrorJson.promedio || mirrorJson.venta || mirrorJson.compra;
      if (rateVal && !isNaN(rateVal)) {
        const roundedRate = Math.round(Number(rateVal) * 100) / 100;
        return {
          success: true,
          rate: roundedRate,
          rawRate: Number(rateVal),
          date: mirrorJson.fechaActualizacion
            ? new Date(mirrorJson.fechaActualizacion).toLocaleDateString('es-VE', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : 'Euro Oficial BCV',
          source: 'Euro Oficial BCV',
          timestamp: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn('No se pudo consultar tasa Euro BCV:', err);
  }

  return {
    success: false,
    rate: 0,
    source: 'Euro Oficial BCV',
    timestamp: new Date().toISOString(),
    error: 'No se pudo consultar la tasa Euro BCV automáticamente. Puedes ingresarla manualmente.',
  };
}

export async function fetchBinanceUsdtRate(): Promise<BcvSyncResult> {
  // Intento 1: Servidor local /api/usdt
  try {
    const res = await fetch('/api/usdt', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.rate && !isNaN(data.rate)) {
        return {
          success: true,
          rate: Number(data.rate),
          rawRate: data.rawRate ? Number(data.rawRate) : Number(data.rate),
          date: data.date || 'Referencia USDT Binance',
          source: data.source || 'Referencia USDT Binance',
          timestamp: data.timestamp || new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn('No se pudo conectar con /api/usdt, intentando mirror directo:', err);
  }

  // Intento 2: Mirror público de referencia paralelo/USDT
  try {
    const mirrorRes = await fetch('https://ve.dolarapi.com/v1/dolares/paralelo', {
      headers: { Accept: 'application/json' },
    });
    if (mirrorRes.ok) {
      const mirrorJson = await mirrorRes.json();
      const rateVal = mirrorJson.promedio || mirrorJson.venta || mirrorJson.compra;
      if (rateVal && !isNaN(rateVal)) {
        const roundedRate = Math.round(Number(rateVal) * 100) / 100;
        return {
          success: true,
          rate: roundedRate,
          rawRate: Number(rateVal),
          date: mirrorJson.fechaActualizacion
            ? new Date(mirrorJson.fechaActualizacion).toLocaleDateString('es-VE', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : 'Referencia USDT Binance',
          source: 'Referencia USDT Binance / Paralelo',
          timestamp: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.warn('No se pudo consultar referencia USDT:', err);
  }

  return {
    success: false,
    rate: 0,
    source: 'Referencia USDT Binance',
    timestamp: new Date().toISOString(),
    error: 'No se pudo consultar la tasa USDT Binance automáticamente. Puedes ingresarla manualmente.',
  };
}

export interface BcvHistoricalRateResult {
  success: boolean;
  requestedDate: string; // YYYY-MM-DD
  effectiveDate: string; // YYYY-MM-DD (exacta o último día hábil previo)
  rate: number;
  rawRate?: number;
  isExactDate: boolean;
  source: string;
  error?: string;
}

interface ClientHistoricalBcvItem {
  fecha: string;
  rate: number;
  rawRate: number;
}

const historicalRateByDateCache = new Map<string, BcvHistoricalRateResult>();
let clientFullHistorySeries: ClientHistoricalBcvItem[] | null = null;
let clientFullHistoryPromise: Promise<ClientHistoricalBcvItem[]> | null = null;

/**
 * Devuelve la fecha actual en zona horaria de Venezuela (America/Caracas) en formato YYYY-MM-DD.
 */
export function getVenezuelaTodayYmd(date: Date = new Date()): string {
  try {
    return date.toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

/**
 * Formatea YYYY-MM-DD a DD/MM/YYYY sin desplazar por zona horaria.
 */
export function formatYmdToVeDisplay(ymd: string): string {
  const m = (ymd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return ymd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

async function fetchDirectHistoricalBcvSeries(): Promise<ClientHistoricalBcvItem[]> {
  if (clientFullHistorySeries && clientFullHistorySeries.length > 0) {
    return clientFullHistorySeries;
  }
  if (clientFullHistoryPromise) return clientFullHistoryPromise;

  clientFullHistoryPromise = (async () => {
    try {
      const res = await fetch('https://ve.dolarapi.com/v1/historicos/dolares/oficial', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json)) {
          const parsed: ClientHistoricalBcvItem[] = [];
          for (const item of json) {
            const fecha = typeof item?.fecha === 'string' ? item.fecha.slice(0, 10) : '';
            const raw = Number(item?.promedio || item?.venta || item?.compra);
            if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && Number.isFinite(raw) && raw > 0) {
              parsed.push({
                fecha,
                rate: Math.round(raw * 100) / 100,
                rawRate: raw,
              });
            }
          }
          parsed.sort((a, b) => a.fecha.localeCompare(b.fecha));
          if (parsed.length > 0) {
            clientFullHistorySeries = parsed;
            return parsed;
          }
        }
      }
    } catch (err) {
      console.warn('No se pudo consultar histórico BCV directo desde DolarApi:', err);
    }
    return [];
  })().finally(() => {
    clientFullHistoryPromise = null;
  });

  return clientFullHistoryPromise;
}

/**
 * Consulta la tasa oficial del BCV correspondiente a una fecha específica (YYYY-MM-DD).
 * - Si la fecha es hoy (Venezuela), retorna la tasa activa vigente del sistema si se provee.
 * - Si es un día anterior, consulta /api/bcv/history y como respaldo el histórico oficial DolarApi
 *   (usando la fecha exacta o el último día hábil previo si fue fin de semana/feriado).
 * - Si no hay conexión, busca en el historial local de ventas registradas en esa fecha.
 */
export async function fetchBcvRateForDate(
  dateYmd: string,
  options?: {
    currentLiveRate?: number;
    localSales?: Array<{ createdAt?: string; bcvRate?: number }>;
  }
): Promise<BcvHistoricalRateResult> {
  const cleanDate = (dateYmd || '').trim().slice(0, 10);
  const todayYmd = getVenezuelaTodayYmd();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return {
      success: false,
      requestedDate: cleanDate,
      effectiveDate: cleanDate,
      rate: options?.currentLiveRate || 0,
      isExactDate: false,
      source: 'Fecha inválida',
      error: 'Selecciona una fecha válida.',
    };
  }

  // Si es la fecha de hoy y tenemos la tasa activa vigente del sistema, usarla como referencia exacta
  if (cleanDate === todayYmd && options?.currentLiveRate && options.currentLiveRate > 0) {
    const rounded = Math.round(options.currentLiveRate * 100) / 100;
    return {
      success: true,
      requestedDate: cleanDate,
      effectiveDate: cleanDate,
      rate: rounded,
      rawRate: rounded,
      isExactDate: true,
      source: 'Tasa BCV oficial vigente hoy',
    };
  }

  const cached = historicalRateByDateCache.get(cleanDate);
  if (cached && cached.success && cached.rate > 0) {
    return cached;
  }

  // Intento 1: Backend local /api/bcv/history
  try {
    const res = await fetch(`/api/bcv/history?date=${encodeURIComponent(cleanDate)}`, {
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      const parsedRate = Number(data?.rate);
      if (data?.success && Number.isFinite(parsedRate) && parsedRate > 0) {
        const result: BcvHistoricalRateResult = {
          success: true,
          requestedDate: cleanDate,
          effectiveDate: data.effectiveDate || cleanDate,
          rate: Math.round(parsedRate * 100) / 100,
          rawRate: data.rawRate ? Number(data.rawRate) : parsedRate,
          isExactDate: Boolean(data.isExactDate),
          source: data.source || 'Histórico Oficial BCV',
        };
        historicalRateByDateCache.set(cleanDate, result);
        return result;
      }
    }
  } catch (err) {
    console.warn('Error consultando /api/bcv/history, intentando respaldo directo:', err);
  }

  // Intento 2: Histórico oficial directo desde DolarApi (CORS habilitado)
  const series = await fetchDirectHistoricalBcvSeries();
  if (series.length > 0) {
    let match: ClientHistoricalBcvItem | null = null;
    for (let i = series.length - 1; i >= 0; i--) {
      if (series[i].fecha <= cleanDate) {
        match = series[i];
        break;
      }
    }
    if (match) {
      const result: BcvHistoricalRateResult = {
        success: true,
        requestedDate: cleanDate,
        effectiveDate: match.fecha,
        rate: match.rate,
        rawRate: match.rawRate,
        isExactDate: match.fecha === cleanDate,
        source: 'Histórico Oficial BCV',
      };
      historicalRateByDateCache.set(cleanDate, result);
      return result;
    }
  }

  // Intento 3: Respaldo offline usando ventas del sistema registradas en esa fecha o fecha previa
  if (Array.isArray(options?.localSales) && options.localSales.length > 0) {
    const candidates: Array<{ fecha: string; rate: number }> = [];
    for (const s of options.localSales) {
      const sRate = Number(s?.bcvRate);
      if (!Number.isFinite(sRate) || sRate <= 0 || !s?.createdAt) continue;
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const ymd = getVenezuelaTodayYmd(d);
      if (ymd <= cleanDate) {
        candidates.push({ fecha: ymd, rate: Math.round(sRate * 100) / 100 });
      }
    }
    candidates.sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (candidates.length > 0) {
      const best = candidates[candidates.length - 1];
      return {
        success: true,
        requestedDate: cleanDate,
        effectiveDate: best.fecha,
        rate: best.rate,
        rawRate: best.rate,
        isExactDate: best.fecha === cleanDate,
        source: 'Historial local del sistema',
      };
    }
  }

  return {
    success: false,
    requestedDate: cleanDate,
    effectiveDate: cleanDate,
    rate: options?.currentLiveRate ? Math.round(options.currentLiveRate * 100) / 100 : 0,
    isExactDate: false,
    source: 'Tasa actual del sistema',
    error: 'No se pudo obtener la tasa histórica de esa fecha. Puedes editarla manualmente.',
  };
}

