import { ProductCategory } from '../types';

export interface CategoryDetectionResult {
  category: ProductCategory | null;
  confidence: 'high' | 'medium' | 'low';
  score: number;
  matchedKeywords: string[];
}

interface CategoryRule {
  /** Normalized canonical keys used to find the matching category inside `availableCategories`. */
  aliases: string[];
  /** High-precision phrases & Venezuelan motorcycle terms (multi-word phrases rank higher). */
  keywords: string[];
  /** Optional lower-priority fallback category aliases if this specific category does not exist. */
  fallbackAliases?: string[];
  /** Extra tie-breaking specificity priority (higher wins ties, e.g., GUAYAS over Frenos for "guaya de freno"). */
  priority: number;
}

export const normalizeCategorySearchText = (value?: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_/\\|.,;:()[\]{}"'«»]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const escapeRegExp = (str: string): string =>
  str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const containsPhrase = (haystack: string, needle: string): boolean => {
  if (!haystack || !needle) return false;
  const escaped = escapeRegExp(needle);
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
  return regex.test(haystack);
};

/**
 * Curated rules for motorcycle spare parts commonly sold in Venezuela.
 * Order/priority ensures specialized categories (Guayas, Rodamientos/Rolineras,
 * Empaques/Juntas/Sellos, Tornillería, Sistema de Combustible) beat broader ones
 * when phrases overlap (e.g., "guaya de freno" -> GUAYAS, "estopera de telescopica" -> EMPAQUES/JUNTAS/SELLOS).
 */
const CATEGORY_RULES: CategoryRule[] = [
  {
    priority: 100,
    aliases: ['guayas', 'guaya', 'cables y guayas', 'guayas y cables'],
    fallbackAliases: ['transmision', 'frenos', 'accesorios'],
    keywords: [
      'guaya de freno',
      'guaya freno',
      'guaya de croche',
      'guaya croche',
      'guaya de cloche',
      'guaya de clutch',
      'guaya clutch',
      'guaya de embrague',
      'guaya embrague',
      'guaya acelerador',
      'guaya de acelerador',
      'guaya velocimetro',
      'guaya de velocimetro',
      'guaya tacometro',
      'guaya de tacometro',
      'guaya odometro',
      'guaya de ahogador',
      'guaya ahogador',
      'guaya choke',
      'guaya de choke',
      'guaya de asiento',
      'guaya asiento',
      'cable de freno',
      'cable de croche',
      'cable de clutch',
      'cable de embrague',
      'cable de acelerador',
      'cable acelerador',
      'cable de velocimetro',
      'cable velocimetro',
      'cable de tacometro',
      'cable ahogador',
      'funda de guaya',
      'terminal de guaya',
      'perro de guaya',
      'tensor de guaya',
      'ajustador de guaya',
      'guayas',
      'guaya',
    ],
  },
  {
    priority: 98,
    aliases: [
      'rodamientos/rolineras',
      'rodamientos rolineras',
      'rodamientos',
      'rolineras',
      'rodamiento',
      'rolinera',
      'balineras',
      'rodamientos y rolineras',
    ],
    fallbackAliases: ['motor', 'transmision'],
    keywords: [
      'rolinera de rueda',
      'rolinera de ciguenal',
      'rolinera de caja',
      'rolinera de corona',
      'rolinera de direccion',
      'rolinera trasera',
      'rolinera delantera',
      'rodamiento de rueda',
      'rodamiento de ciguenal',
      'rodamiento de direccion',
      'rodamiento de caja',
      'cuna de direccion',
      'cunas de direccion',
      'pista de direccion',
      'canastilla de biela',
      'canastilla de piston',
      'canastilla',
      'canastillas',
      'rolineras',
      'rolinera',
      'rodamientos',
      'rodamiento',
      'balineras',
      'balinera',
      'cojinete',
      'cojinetes',
      'munonera',
      'cunas',
      '6001',
      '6002',
      '6003',
      '6004',
      '6200',
      '6201',
      '6202',
      '6203',
      '6204',
      '6205',
      '6300',
      '6301',
      '6302',
      '6303',
      '6304',
      '63 22',
      '63/22',
      '62/22',
      '6201rs',
      '6202rs',
      '6203rs',
      '6301rs',
      '6302rs',
    ],
  },
  {
    priority: 96,
    aliases: [
      'empaques/juntas/sellos',
      'empaques juntas sellos',
      'empaques',
      'empacaduras',
      'juntas',
      'sellos',
      'estoperas',
      'empaques y sellos',
      'empaques y estoperas',
    ],
    fallbackAliases: ['motor'],
    keywords: [
      'kit de empacaduras',
      'juego de empacaduras',
      'kit de empaques',
      'juego de empaques',
      'empacadura de cilindro',
      'empacadura de culata',
      'empacadura de camara',
      'empacadura de tapa',
      'empacadura de croche',
      'empacadura de escape',
      'empacadura de carter',
      'empacadura de base',
      'empaque de escape',
      'empaque de cilindro',
      'empaque de culata',
      'empaque de tapa',
      'sello de valvula',
      'sellos de valvula',
      'goma de valvula',
      'gomas de valvula',
      'sello mecanico',
      'sello de bomba',
      'sello de agua',
      'estopera de telescopica',
      'estoperas de telescopica',
      'estopera de barra',
      'estopera de ciguenal',
      'estopera de pinon',
      'estopera de eje',
      'estopera de rueda',
      'estopera de palanca',
      'estopera de cambios',
      'estopera de arranque',
      'estopera de bomba',
      'reten de horquilla',
      'reten de telescopica',
      'reten de ciguenal',
      'reten de valvula',
      'o ring',
      'o rings',
      'oring',
      'orings',
      'empacaduras',
      'empacadura',
      'empaques',
      'empaque',
      'estoperas',
      'estopera',
      'retenes',
      'reten',
      'juntas',
      'junta',
      'sellos',
      'sello',
    ],
  },
  {
    priority: 94,
    aliases: [
      'tornilleria',
      'tornillería',
      'tornillos',
      'tornillos y tuercas',
      'fijacion',
      'ferreteria',
    ],
    fallbackAliases: ['accesorios'],
    keywords: [
      'tornillo de corona',
      'tornillo de disco',
      'tornillo de drenaje',
      'tornillo de aceite',
      'tornillo de escape',
      'tornillo allen',
      'tornillo bristol',
      'esparrago de escape',
      'esparrago de corona',
      'esparrago de cilindro',
      'tuerca de eje',
      'tuerca de corona',
      'tuerca de volante',
      'tuerca de direccion',
      'tuerca castillo',
      'tuerca de seguridad',
      'arandela de cobre',
      'arandela de presion',
      'arandela plana',
      'seguro seeger',
      'anillo seeger',
      'abrazadera sin fin',
      'abrazadera de escape',
      'tornillos',
      'tornillo',
      'tuercas',
      'tuerca',
      'arandelas',
      'arandela',
      'pernos',
      'perno',
      'esparragos',
      'esparrago',
      'prisioneros',
      'prisionero',
      'pasadores',
      'pasador',
      'chavetas',
      'chaveta',
      'seeger',
      'circlip',
      'grapas',
      'grapa',
      'clips',
      'clip',
      'abrazaderas',
      'abrazadera',
      'tirrap',
      'tirraps',
      'remaches',
      'remache',
      'bristol',
      'allen',
      'tornilleria',
    ],
  },
  {
    priority: 90,
    aliases: [
      'sistema de combustible',
      'combustible',
      'carburacion',
      'carburador',
      'inyeccion',
      'alimentacion',
    ],
    fallbackAliases: ['motor'],
    keywords: [
      'bomba de gasolina',
      'bomba gasolina',
      'filtro de gasolina',
      'filtro gasolina',
      'llave de gasolina',
      'llave gasolina',
      'llave de tanque',
      'pila de gasolina',
      'manguera de gasolina',
      'manguera gasolina',
      'kit de carburador',
      'reparacion de carburador',
      'aguja de carburador',
      'taza de carburador',
      'cuba de carburador',
      'diafragma de carburador',
      'embolo de carburador',
      'boya de carburador',
      'tapa de gasolina',
      'tapa de tanque',
      'tapon de tanque',
      'tanque de gasolina',
      'tanque de combustible',
      'flotante de gasolina',
      'flotador de gasolina',
      'medidor de gasolina',
      'sensor de gasolina',
      'valvula de gasolina',
      'ducto de admision',
      'tovera de admision',
      'tobera de admision',
      'multiple de admision',
      'cuerpo de aceleracion',
      'filtro de aire',
      'caja filtro de aire',
      'caja filtro',
      'esponja de filtro',
      'elemento de aire',
      'carburadores',
      'carburador',
      'inyectores',
      'inyector',
      'chicleres',
      'chicler',
      'chicle',
      'surtidor',
      'flotante',
      'flotador',
      'tobera',
      'tovera',
      'combustible',
      'gasolina',
    ],
  },
  {
    priority: 85,
    aliases: ['lubricantes', 'aceites y lubricantes', 'aceites', 'quimicos'],
    keywords: [
      'aceite de motor',
      'aceite 4t',
      'aceite 2t',
      'aceite 20w50',
      'aceite 20w 50',
      'aceite 10w40',
      'aceite 10w 40',
      'aceite 10w30',
      'aceite 15w40',
      'aceite hidraulico',
      'aceite de horquilla',
      'aceite de telescopica',
      'aceite sintetico',
      'aceite semisintetico',
      'aceite mineral',
      'lubricante de cadena',
      'limpiador de cadena',
      'grasa para cadena',
      'grasa de litio',
      'grasa grafito',
      'limpia carburador',
      'limpiador de carburador',
      'limpia contacto',
      'limpia contactos',
      'afloja todo',
      'aflojatodo',
      'silicon gris',
      'silicon negro',
      'silicon rojo',
      'silicon alta temperatura',
      'liga de freno',
      'fluido de freno',
      'dot 3',
      'dot 4',
      'dot3',
      'dot4',
      '20w50',
      '20w 50',
      '10w40',
      '10w 40',
      '10w30',
      '10w 30',
      '15w40',
      '15w 40',
      '5w30',
      'lubricantes',
      'lubricante',
      'aceites',
      'aceite',
      'grasas',
      'grasa',
      'refrigerante',
      'coolant',
      'anticongelante',
      'carbuclin',
      'desengrasante',
      'valvulina',
      'wd40',
      'wd 40',
      'motul',
      'yamalube',
      'castrol',
      'liqui moly',
      'havoline',
      'aditivo',
    ],
  },
  {
    priority: 82,
    aliases: ['tapiceria', 'tapicería', 'asientos', 'forros', 'asientos y tapiceria'],
    keywords: [
      'forro de asiento',
      'funda de asiento',
      'tapizado de asiento',
      'esponja de asiento',
      'espuma de asiento',
      'base de asiento',
      'cuero de asiento',
      'malla de asiento',
      'asiento completo',
      'forro antiresbalante',
      'forro antideslizante',
      'tapiceria',
      'asientos',
      'asiento',
      'sillin',
      'forros',
      'forro',
      'fundas',
      'funda de sillin',
      'antiresbalante',
      'antideslizante',
      'semicuero',
      'gomaespuma',
      'espuma',
      'vinil',
      'cojin',
      'respaldar',
      'respaldo',
      'tapizado',
      'tapizar',
    ],
  },
  {
    priority: 80,
    aliases: ['frenos', 'freno', 'sistema de frenos'],
    keywords: [
      'pastillas de freno',
      'pastilla de freno',
      'pastillas delanteras',
      'pastillas traseras',
      'bandas de freno',
      'banda de freno',
      'banda trasera',
      'banda delantera',
      'disco de freno',
      'disco delantero',
      'disco trasero',
      'bomba de freno',
      'cilindro maestro',
      'manilla de freno',
      'leva de freno',
      'pedal de freno',
      'varilla de freno',
      'manguera de freno',
      'latiguillo de freno',
      'kit de caliper',
      'reparacion de bomba de freno',
      'chupa de freno',
      'visor de bomba',
      'vaso de freno',
      'tambor de freno',
      'resorte de banda',
      'pin de pastilla',
      'portabanda',
      'porta banda',
      'portazapata',
      'frenos',
      'freno',
      'pastillas',
      'pastilla',
      'bandas',
      'banda',
      'zapatas',
      'zapata',
      'caliper',
      'mordaza',
      'latiguillo',
    ],
  },
  {
    priority: 78,
    aliases: ['llantas', 'cauchos', 'cauchos y llantas', 'neumaticos', 'ruedas'],
    keywords: [
      'camara de aire',
      'valvula de caucho',
      'caucho delantero',
      'caucho trasero',
      'caucho tubeless',
      'rin delantero',
      'rin trasero',
      'rin 14',
      'rin 16',
      'rin 17',
      'rin 18',
      'rin 19',
      'rin 21',
      '80 90',
      '90 90',
      '100 90',
      '110 90',
      '120 80',
      '130 70',
      '130 90',
      '2 50',
      '2 75',
      '3 00',
      '3 50',
      '4 10',
      'tapa valvula',
      'sello matico',
      'sellomatico',
      'llantas',
      'llanta',
      'cauchos',
      'caucho',
      'neumaticos',
      'neumatico',
      'tripas',
      'tripa',
      'rines',
      'rin',
      'aros',
      'aro',
      'rayos',
      'niples',
      'manzana',
      'maza',
      'gusanillo',
      'tubeless',
      'parches',
      'parche',
    ],
  },
  {
    priority: 76,
    aliases: ['suspension', 'suspensión', 'amortiguacion', 'telescopicas'],
    keywords: [
      'barra telescopica',
      'barras telescopicas',
      'telescopica delantera',
      'amortiguador trasero',
      'amortiguador delantero',
      'buje de tijera',
      'buje de horquilla',
      'buje de amortiguador',
      'guardapolvo de telescopica',
      'tapon de telescopica',
      'eje de tijera',
      'brazo oscilante',
      'link de suspension',
      'base de horquilla',
      'platina de direccion',
      'suspension',
      'amortiguadores',
      'amortiguador',
      'monoshock',
      'telescopicas',
      'telescopica',
      'barras',
      'botella',
      'botellas',
      'horquillon',
      'horquilla',
      'tijera',
      'meseta',
      'polvera',
      'resorte',
      'espiral',
      'bieleta',
      'yugo',
    ],
  },
  {
    priority: 74,
    aliases: ['electrico', 'eléctrico', 'electricidad', 'sistema electrico', 'iluminacion'],
    keywords: [
      'bobina de alta',
      'bobina de encendido',
      'plato de bobina',
      'plato de bobinas',
      'capuchon de bujia',
      'cable de bujia',
      'switch de encendido',
      'cilindro de encendido',
      'sensor de velocidad',
      'sensor de oxigeno',
      'sensor tps',
      'porta fusible',
      'cableado electrico',
      'ramal electrico',
      'arnes electrico',
      'luz led',
      'faro led',
      'bombillo led',
      'cargador usb',
      'toma usb',
      'freno stop',
      'luz de stop',
      'luz trasera',
      'electrico',
      'bujias',
      'bujia',
      'baterias',
      'bateria',
      'cdi',
      'bobina',
      'bobinas',
      'estator',
      'estatores',
      'regulador',
      'rectificador',
      'relay',
      'rele',
      'relevador',
      'flasher',
      'destellador',
      'cochinito',
      'chanchito',
      'solenoide',
      'switche',
      'switchera',
      'switch',
      'llavin',
      'comando',
      'comandos',
      'mando',
      'ramal',
      'arnes',
      'farola',
      'faro',
      'silvin',
      'bombillos',
      'bombillo',
      'luces',
      'stop',
      'led',
      'direccionales',
      'direccional',
      'cruces',
      'cruce',
      'intermitente',
      'guinador',
      'corneta',
      'bocina',
      'pito',
      'capuchon',
      'captadora',
      'tablero',
      'velocimetro',
      'tacometro',
      'odometro',
      'fusible',
      'fusibles',
      'portafusible',
      'alarma',
      'exploradoras',
      'exploradora',
    ],
  },
  {
    priority: 72,
    aliases: ['transmision', 'transmisión', 'arrastre', 'kit de arrastre', 'embrague', 'caja'],
    keywords: [
      'kit de arrastre',
      'kit arrastre',
      'pinon delantero',
      'pinon de ataque',
      'pinon de caja',
      'pinon trasero',
      'disco de croche',
      'discos de croche',
      'disco de embrague',
      'discos de embrague',
      'plato opresor',
      'campana de croche',
      'canasta de croche',
      'manilla de croche',
      'manilla de clutch',
      'goma de corona',
      'gomas de corona',
      'goma de damper',
      'gomas de damper',
      'buje de corona',
      'porta corona',
      'caja de velocidades',
      'horquilla de caja',
      'selector de cambios',
      'eje de cambios',
      'pedal de cambio',
      'pata de cambios',
      'pata de cambio',
      'palanca de cambios',
      'eje secundario',
      'eje primario',
      'eje de salida',
      'candado de cadena',
      'union de cadena',
      'cadena reforzada',
      'cadena 428',
      'cadena 520',
      'cadena 420',
      'zapata de croche',
      'transmision',
      'arrastre',
      'cadena',
      'cadenas',
      'corona',
      'catalina',
      'catarina',
      'sprocket',
      'pinon',
      'pinones',
      'croche',
      'cloche',
      'clutch',
      'embrague',
      'portacorona',
      'damper',
      'correa',
      'variador',
      'rolos',
      'centrifugo',
      'polea',
      'eslabon',
    ],
  },
  {
    priority: 70,
    aliases: ['motor', 'partes de motor', 'mecanica', 'escape'],
    keywords: [
      'kit de cilindro',
      'kit cilindro',
      'kit de piston',
      'kit de biela',
      'anillos de piston',
      'pasador de piston',
      'valvula de admision',
      'valvula de escape',
      'arbol de levas',
      'eje de levas',
      'cadena de tiempo',
      'tensor de cadenilla',
      'guia de cadenilla',
      'bomba de aceite',
      'motor de arranque',
      'corona de arranque',
      'plato de bendix',
      'tapa de motor',
      'tapa de croche',
      'tapa de valvula',
      'resorte de valvula',
      'pata de arranque',
      'pedal de arranque',
      'pedal de encendido',
      'pedal de prender',
      'pata de prender',
      'tubo de escape',
      'varilla medidora',
      'tapa de aceite',
      'codo de escape',
      'boca de escape',
      'motor',
      'pistones',
      'piston',
      'anillos',
      'anillo',
      'cilindro',
      'camisa',
      'culata',
      'camara',
      'cabezote',
      'valvulas',
      'valvula',
      'balancines',
      'balancin',
      'biela',
      'ciguenal',
      'carter',
      'cadenilla',
      'patin',
      'volante',
      'volanta',
      'arranque',
      'bendix',
      'crank',
      'cranc',
      'escape',
      'silenciador',
      'resonador',
      'multiple',
      'colector',
    ],
  },
  {
    priority: 65,
    aliases: ['carroceria', 'carrocería', 'plasticos', 'plásticos', 'carenado', 'chasis'],
    keywords: [
      'goma de pedal de prender',
      'goma de pedal',
      'goma de posapie',
      'goma de estribo',
      'goma de tanque',
      'tapa lateral',
      'tapas laterales',
      'tapa de cola',
      'pata lateral',
      'pata de lado',
      'gato central',
      'cubre cadena',
      'soporte de faro',
      'porta placa',
      'portaplaca',
      'carroceria',
      'carenado',
      'carenaje',
      'guardabarros',
      'guardabarro',
      'guardafangos',
      'guardafango',
      'salpicadera',
      'guardacadena',
      'colin',
      'pechera',
      'quillas',
      'quilla',
      'visera',
      'cupula',
      'parabrisas',
      'careta',
      'mascara',
      'chasis',
      'cuadro',
      'parrilla',
      'portabulto',
      'posapies',
      'posapie',
      'reposapies',
      'estribos',
      'estribo',
      'parador',
      'caballete',
      'espejos',
      'espejo',
      'retrovisores',
      'retrovisor',
      'manubrio',
      'cachas',
      'cacha',
      'calcomanias',
      'calcomania',
      'stickers',
      'sticker',
      'defensa',
      'mataperro',
      'slider',
      'slayder',
      'emblema',
      'plasticos',
      'plastico',
    ],
  },
  {
    priority: 50,
    aliases: ['accesorios', 'accesorio', 'general', 'otros'],
    keywords: [
      'porta telefono',
      'portacelular',
      'soporte de telefono',
      'cubre punos',
      'malla pulpo',
      'cadena antirrobo',
      'forro de moto',
      'funda de moto',
      'bomba de aire',
      'cascos',
      'casco',
      'guantes',
      'guante',
      'impermeable',
      'poncho',
      'chaqueta',
      'rodillera',
      'rodilleras',
      'codera',
      'chaleco',
      'maleta',
      'maletero',
      'baul',
      'alforja',
      'alforjas',
      'pulpo',
      'candado',
      'punos',
      'puno',
      'mangos',
      'grips',
      'handguard',
      'cortaviento',
      'gafas',
      'pasamontana',
      'llavero',
      'herramienta',
      'herramientas',
      'inflador',
      'accesorios',
      'accesorio',
    ],
  },
];

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'y',
  'e',
  'o',
  'u',
  'en',
  'para',
  'por',
  'con',
  'sin',
  'tipo',
  'kit',
  'juego',
  'set',
  'par',
  'moto',
  'motos',
  'repuesto',
  'repuestos',
  'parte',
  'partes',
  'sistema',
]);

function findMatchingCatalogCategory(
  aliases: string[],
  availableCategories: ProductCategory[]
): ProductCategory | null {
  if (!availableCategories || availableCategories.length === 0) return null;

  const normalizedEntries = availableCategories.map((raw) => ({
    raw,
    norm: normalizeCategorySearchText(raw),
  }));

  for (const alias of aliases) {
    const aliasNorm = normalizeCategorySearchText(alias);
    if (!aliasNorm) continue;
    const exact = normalizedEntries.find((entry) => entry.norm === aliasNorm);
    if (exact) return exact.raw;
  }

  for (const alias of aliases) {
    const aliasNorm = normalizeCategorySearchText(alias);
    if (!aliasNorm || aliasNorm.length < 4) continue;
    const partial = normalizedEntries.find(
      (entry) =>
        entry.norm.includes(aliasNorm) ||
        (entry.norm.length >= 4 && aliasNorm.includes(entry.norm))
    );
    if (partial) return partial.raw;
  }

  return null;
}

/**
 * Auto-detects the best matching catalog category from a product's name and/or description,
 * returning the exact category label present in `availableCategories`.
 */
export function detectCategoryFromText(
  name: string,
  description: string,
  availableCategories: ProductCategory[]
): CategoryDetectionResult {
  const emptyResult: CategoryDetectionResult = {
    category: null,
    confidence: 'low',
    score: 0,
    matchedKeywords: [],
  };

  if (!availableCategories || availableCategories.length === 0) return emptyResult;

  const nameNorm = normalizeCategorySearchText(name);
  const descNorm = normalizeCategorySearchText(description);
  if (nameNorm.length < 2 && descNorm.length < 3) return emptyResult;

  const scoreByCategory = new Map<
    string,
    { category: ProductCategory; score: number; priority: number; keywords: Set<string> }
  >();

  const addScore = (
    cat: ProductCategory,
    delta: number,
    priority: number,
    keyword: string
  ) => {
    const key = cat.trim().toLowerCase();
    const existing = scoreByCategory.get(key);
    if (existing) {
      existing.score += delta;
      if (priority > existing.priority) existing.priority = priority;
      existing.keywords.add(keyword);
    } else {
      scoreByCategory.set(key, {
        category: cat,
        score: delta,
        priority,
        keywords: new Set([keyword]),
      });
    }
  };

  const resolveRuleTarget = (rule: CategoryRule): { cat: ProductCategory; isFallback: boolean } | null => {
    const direct = findMatchingCatalogCategory(rule.aliases, availableCategories);
    if (direct) return { cat: direct, isFallback: false };
    if (rule.fallbackAliases) {
      const fallback = findMatchingCatalogCategory(rule.fallbackAliases, availableCategories);
      if (fallback) return { cat: fallback, isFallback: true };
    }
    return null;
  };

  for (const rule of CATEGORY_RULES) {
    const resolved = resolveRuleTarget(rule);
    if (!resolved) continue;

    // Sort longest phrases first so specific multi-word terms drive the score
    // and avoid double-counting shorter sub-phrases already matched on the same field.
    const matchedNamePhrases: string[] = [];
    const matchedDescPhrases: string[] = [];

    for (const kw of rule.keywords) {
      const kwNorm = normalizeCategorySearchText(kw);
      if (!kwNorm) continue;
      const wordCount = kwNorm.split(' ').length;
      const isMultiWord = wordCount >= 2;

      const inName =
        nameNorm.length > 0 &&
        containsPhrase(nameNorm, kwNorm) &&
        !matchedNamePhrases.some((prev) => containsPhrase(prev, kwNorm));
      const inDesc =
        descNorm.length > 0 &&
        containsPhrase(descNorm, kwNorm) &&
        !matchedDescPhrases.some((prev) => containsPhrase(prev, kwNorm));

      if (inName) {
        matchedNamePhrases.push(kwNorm);
        // Multi-word phrases in the product name receive strong weight (e.g., "guaya de freno").
        // Keywords appearing at the very start of the name (head noun, e.g., "O-ring tapa de válvula")
        // represent what the part actually IS and receive a clear head-term bonus.
        const isHeadTerm = nameNorm === kwNorm || nameNorm.startsWith(`${kwNorm} `);
        const base =
          (isMultiWord ? 18 + wordCount * 5 : kwNorm.length >= 6 ? 11 : 9) +
          (isHeadTerm ? 10 : 0);
        const weight = resolved.isFallback ? Math.round(base * 0.72) : base;
        addScore(resolved.cat, weight, rule.priority, kw);
      } else if (inDesc) {
        matchedDescPhrases.push(kwNorm);
        const base = isMultiWord ? 10 + wordCount * 3 : kwNorm.length >= 6 ? 6 : 5;
        const weight = resolved.isFallback ? Math.round(base * 0.7) : base;
        addScore(resolved.cat, weight, rule.priority, kw);
      }
    }
  }

  // Also check custom categories created by the store admin directly by their own words
  // (e.g., a custom category "Cascos", "Filtros", or "Iluminación LED").
  const knownAliasSet = new Set<string>();
  for (const rule of CATEGORY_RULES) {
    for (const a of rule.aliases) {
      knownAliasSet.add(normalizeCategorySearchText(a));
    }
  }

  for (const cat of availableCategories) {
    const catNorm = normalizeCategorySearchText(cat);
    if (!catNorm) continue;
    const isCustomCat = !knownAliasSet.has(catNorm);
    const wordCount = catNorm.split(' ').length;

    if (catNorm.length >= 4 && containsPhrase(nameNorm, catNorm)) {
      if (isCustomCat) {
        addScore(cat, wordCount >= 2 ? 42 : 24, 105, cat);
        continue;
      }
      if (wordCount >= 2) {
        addScore(cat, 22, 88, cat);
        continue;
      }
    }

    const tokens = catNorm
      .split(' ')
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));

    for (const token of tokens) {
      const singular = token.endsWith('s') && token.length >= 5 ? token.slice(0, -1) : token;
      if (containsPhrase(nameNorm, token) || containsPhrase(nameNorm, singular)) {
        addScore(cat, isCustomCat ? 14 : 6, isCustomCat ? 85 : 55, token);
      } else if (containsPhrase(descNorm, token) || containsPhrase(descNorm, singular)) {
        addScore(cat, isCustomCat ? 7 : 3, isCustomCat ? 85 : 55, token);
      }
    }
  }

  if (scoreByCategory.size === 0) return emptyResult;

  const ranked = Array.from(scoreByCategory.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.priority - a.priority;
  });

  const top = ranked[0];
  const confidence: CategoryDetectionResult['confidence'] =
    top.score >= 16 ? 'high' : top.score >= 9 ? 'medium' : 'low';

  return {
    category: top.category,
    confidence,
    score: top.score,
    matchedKeywords: Array.from(top.keywords).slice(0, 4),
  };
}
