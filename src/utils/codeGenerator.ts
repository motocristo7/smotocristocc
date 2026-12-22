// Utilidades para generar códigos SKU cortos (máx. 5 caracteres alfanuméricos)
// y códigos de barra EAN-8 / EAN-13 compatibles con cualquier lector láser, CCD, 2D o cámara móvil.

const SPANISH_STOPWORDS = new Set([
  'DE',
  'DEL',
  'LA',
  'EL',
  'LOS',
  'LAS',
  'CON',
  'PARA',
  'POR',
  'SIN',
  'EN',
  'UN',
  'UNA',
  'UNOS',
  'UNAS',
  'Y',
  'O',
  'E',
  'U',
  'A',
  'AL',
  'TIPO',
  'MODELO',
  'MOD',
  'REF',
  'ORIG',
  'ORIGINAL',
  'NUEVO',
  'NUEVA',
  'GEN',
  'GENERICO',
  'GENERICA',
  'UNIVERSAL',
  'COLOR',
  'TALLA',
  'MEDIDA',
  'TAMANO',
  'PIEZA',
  'UNIDAD',
  'UND',
]);

const normalizeTokenText = (raw: string): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const extractMeaningfulTokens = (raw: string): string[] => {
  const normalized = normalizeTokenText(raw);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter((tok) => tok.length >= 2 && !SPANISH_STOPWORDS.has(tok) && !/^\d+$/.test(tok));
};

export interface GenerateShortSkuOptions {
  name?: string;
  description?: string;
  category?: string;
  brand?: string;
  variantLabel?: string;
  existingSkus?: Iterable<string>;
}

const SKU_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Genera un código SKU corto y único compuesto únicamente por letras y números,
 * estrictamente de máximo 5 caracteres (ej: `KE482`, `BU739`, `KER42`).
 */
export const generateShortSku = (options: GenerateShortSkuOptions): string => {
  const used = new Set<string>();
  if (options.existingSkus) {
    for (const s of options.existingSkus) {
      const clean = (s || '').trim().toUpperCase();
      if (clean) used.add(clean);
    }
  }

  const nameTokens = extractMeaningfulTokens(options.name || '');
  const descTokens = extractMeaningfulTokens(options.description || '');
  const brandTokens = extractMeaningfulTokens(options.brand || '');
  const catTokens = extractMeaningfulTokens(options.category || '');

  const combined: string[] = [];
  const pushUnique = (tok: string) => {
    if (tok && !combined.includes(tok)) combined.push(tok);
  };

  nameTokens.forEach(pushUnique);
  if (combined.length < 2) descTokens.forEach(pushUnique);
  if (combined.length < 2) brandTokens.forEach(pushUnique);
  if (combined.length < 1) catTokens.forEach(pushUnique);

  const lettersOnly = (tok: string) => tok.replace(/[^A-Z]/g, '');

  // Construir prefijo corto de 2 letras a partir del nombre/descripción (ej: "Kit Embrague" -> "KE")
  let baseLetters = 'AR';
  if (combined.length >= 2) {
    const l1 = lettersOnly(combined[0])[0];
    const l2 = lettersOnly(combined[1])[0];
    baseLetters = `${l1 || 'A'}${l2 || 'R'}`;
  } else if (combined.length === 1) {
    const l = lettersOnly(combined[0]);
    if (l.length >= 2) baseLetters = l.slice(0, 2);
    else if (l.length === 1) baseLetters = `${l}X`;
  }

  // Si es variante, añadir 1 letra/dígito inicial representativo (ej: "Rojo" -> "R")
  const varClean = normalizeTokenText(options.variantLabel || '').replace(/[^A-Z0-9]/g, '');
  const varCue = varClean ? varClean[0] : '';

  const pickDigits = (len: number, allowZero = false): string => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
      const min = allowZero ? 0 : 1;
      const span = allowZero ? 10 : 9;
      out += String(min + Math.floor(Math.random() * span));
    }
    return out;
  };

  const prefixWithVar = varCue ? `${baseLetters}${varCue}`.slice(0, 3) : baseLetters.slice(0, 2);
  const digitsNeededPrimary = Math.max(1, 5 - prefixWithVar.length);

  // Intento 1: prefijo significativo (+ cue variante) + números variados, total exactamente 5 chars
  for (let i = 0; i < 400; i += 1) {
    const candidate = `${prefixWithVar}${pickDigits(digitsNeededPrimary, i >= 200)}`;
    if (
      candidate.length <= 5 &&
      /[A-Z]/.test(candidate) &&
      /\d/.test(candidate) &&
      !used.has(candidate)
    ) {
      return candidate;
    }
  }

  // Intento 2: solo 2 letras base + 3 dígitos variados (5 chars)
  for (let i = 0; i < 500; i += 1) {
    const candidate = `${baseLetters}${pickDigits(3, i >= 250)}`;
    if (!used.has(candidate)) return candidate;
  }

  // Intento 3: 1 letra base + 4 dígitos variados (5 chars)
  const firstLetter = baseLetters[0] || 'A';
  for (let i = 0; i < 800; i += 1) {
    const candidate = `${firstLetter}${pickDigits(4, i >= 400)}`;
    if (!used.has(candidate)) return candidate;
  }

  // Respaldo final: 5 caracteres alfanuméricos garantizando letras y números
  for (let i = 0; i < 1000; i += 1) {
    const a = SKU_LETTERS[Math.floor(Math.random() * SKU_LETTERS.length)];
    const b = SKU_LETTERS[Math.floor(Math.random() * SKU_LETTERS.length)];
    const candidate = `${a}${b}${pickDigits(3, true)}`;
    if (!used.has(candidate)) return candidate;
  }

  return `${firstLetter}${String(Date.now()).slice(-4)}`;
};

/**
 * Calcula el dígito verificador oficial GS1 Mod-10 para un EAN-13.
 */
export const computeEan13CheckDigit = (twelveDigits: string): string => {
  const digits = twelveDigits.replace(/\D/g, '');
  if (digits.length !== 12) return '0';
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  return String((10 - (sum % 10)) % 10);
};

/**
 * Valida que una cadena sea un código EAN-13 estándar de 13 dígitos con dígito verificador correcto.
 */
export const isValidEan13 = (code?: string | null): boolean => {
  const clean = (code || '').trim();
  if (!/^\d{13}$/.test(clean)) return false;
  return computeEan13CheckDigit(clean.slice(0, 12)) === clean[12];
};

/**
 * Calcula el dígito verificador oficial GS1 Mod-10 para un EAN-8.
 */
export const computeEan8CheckDigit = (sevenDigits: string): string => {
  const digits = sevenDigits.replace(/\D/g, '');
  if (digits.length !== 7) return '0';
  let sum = 0;
  for (let i = 0; i < 7; i += 1) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n * 3 : n;
  }
  return String((10 - (sum % 10)) % 10);
};

/**
 * Valida que una cadena sea un código EAN-8 estándar de 8 dígitos con dígito verificador correcto.
 */
export const isValidEan8 = (code?: string | null): boolean => {
  const clean = (code || '').trim();
  if (!/^\d{8}$/.test(clean)) return false;
  return computeEan8CheckDigit(clean.slice(0, 7)) === clean[7];
};

/**
 * Valida que una cadena sea un código de barra GS1 estándar soportado (EAN-8 o EAN-13).
 */
export const isValidEanBarcode = (code?: string | null): boolean =>
  isValidEan8(code) || isValidEan13(code);

/**
 * Genera una cadena numérica de dígitos variados (sin largas filas de ceros ni triples repetidos).
 */
const generateVariedDigits = (length: number, allowZero = false): string => {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const min = allowZero ? 0 : 1;
    const span = allowZero ? 10 : 9;
    let digit = min + Math.floor(Math.random() * span);
    if (
      out.length >= 2 &&
      Number(out[out.length - 1]) === digit &&
      Number(out[out.length - 2]) === digit
    ) {
      digit = min + ((digit - min + 1 + Math.floor(Math.random() * (span - 1))) % span);
    }
    out += String(digit);
  }
  return out;
};

/**
 * Genera un código de barras corto estándar EAN-8 (8 dígitos, prefijo interno `2`),
 * con buena variación numérica y sin cadenas de ceros. Compatible con cualquier lector.
 */
export const generateEan8Barcode = (existingBarcodes?: Iterable<string>): string => {
  const used = new Set<string>();
  if (existingBarcodes) {
    for (const raw of existingBarcodes) {
      const clean = (raw || '').trim();
      if (clean) used.add(clean);
    }
  }

  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const body = `2${generateVariedDigits(6, attempt >= 2500)}`;
    const full = `${body}${computeEan8CheckDigit(body)}`;
    if (!used.has(full)) return full;
  }

  const fallbackBody = `2${String(Date.now()).replace(/0/g, '7').slice(-6)}`;
  return `${fallbackBody}${computeEan8CheckDigit(fallbackBody)}`;
};

/**
 * Genera un código de barras estándar EAN-13 único con prefijo GS1 de uso interno (`2`),
 * con buena variación numérica y sin cadenas de ceros.
 */
export const generateEan13Barcode = (existingBarcodes?: Iterable<string>): string => {
  const used = new Set<string>();
  if (existingBarcodes) {
    for (const raw of existingBarcodes) {
      const clean = (raw || '').trim();
      if (clean) used.add(clean);
    }
  }

  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const body = `2${generateVariedDigits(11, attempt >= 2500)}`;
    const full = `${body}${computeEan13CheckDigit(body)}`;
    if (!used.has(full)) return full;
  }

  const fallbackBody = `2${String(Date.now()).replace(/0/g, '7').slice(-11).padStart(11, '4')}`;
  return `${fallbackBody}${computeEan13CheckDigit(fallbackBody)}`;
};

// Tablas oficiales GS1 EAN-8 / EAN-13
const EAN_L_CODES = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];

const EAN_R_CODES = EAN_L_CODES.map((bits) =>
  bits
    .split('')
    .map((b) => (b === '1' ? '0' : '1'))
    .join('')
);

const EAN_G_CODES = EAN_R_CODES.map((bits) => bits.split('').reverse().join(''));

const EAN_PARITY_MAP = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

/**
 * Codifica un EAN-8 válido en su secuencia exacta de 67 módulos binarios ('1' = barra, '0' = espacio).
 */
export const encodeEan8Bits = (code: string): string | null => {
  const clean = (code || '').trim();
  if (!isValidEan8(clean)) return null;

  let bits = '101'; // Guarda izquierda
  for (let i = 0; i < 4; i += 1) {
    bits += EAN_L_CODES[Number(clean[i])];
  }
  bits += '01010'; // Guarda central
  for (let i = 4; i < 8; i += 1) {
    bits += EAN_R_CODES[Number(clean[i])];
  }
  bits += '101'; // Guarda derecha
  return bits;
};

/**
 * Codifica un EAN-13 válido en su secuencia exacta de 95 módulos binarios ('1' = barra, '0' = espacio).
 */
export const encodeEan13Bits = (code: string): string | null => {
  const clean = (code || '').trim();
  if (!isValidEan13(clean)) return null;

  const firstDigit = Number(clean[0]);
  const parity = EAN_PARITY_MAP[firstDigit];
  let bits = '101'; // Guarda izquierda

  for (let i = 0; i < 6; i += 1) {
    const d = Number(clean[i + 1]);
    bits += parity[i] === 'L' ? EAN_L_CODES[d] : EAN_G_CODES[d];
  }

  bits += '01010'; // Guarda central

  for (let i = 7; i < 13; i += 1) {
    const d = Number(clean[i]);
    bits += EAN_R_CODES[d];
  }

  bits += '101'; // Guarda derecha
  return bits;
};
