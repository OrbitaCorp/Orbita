import { TIENDA_SUBRUBROS } from '../../../onboarding/onboarding.service';
import { RUBROS_TURNOS, rubroTurnos } from '../../../onboarding/rubros-turnos';

// El rubro en el alta por WhatsApp. Los rubros de tienda son 29 y una lista de WhatsApp muestra hasta 10 filas: por eso
// se pregunta "¿qué vendés?" en texto libre y la IA lo traduce a la lista cerrada (con estas palabras como respaldo si la
// IA no contesta). Si no sale nada, se muestran los más comunes.

export interface Rubro {
  key: string;
  label: string;
  descripcion: string;
}

export const RUBROS: readonly Rubro[] = TIENDA_SUBRUBROS.map((r) => ({ key: r.key, label: r.label, descripcion: r.descripcion }));

// Turismo / Traslados no es un rubro de tienda: es otro tipo de negocio (Business.industry = 'turismo'), con su panel,
// sus plantillas y su Orbi. Es un MVP que no se ofrece en público: no aparece en la lista de rubros ni en el alta de la
// web. En el alta por WhatsApp se llega solo si la persona lo nombra (mencionaTurismo), si la IA lo reconoce en lo que
// cuenta, o si su número ya vino marcado desde el super panel.
export const RUBRO_TURISMO = 'turismo';
const NOMBRE_TURISMO = 'Traslados';

/** Los 9 que se ofrecen en la lista, más "Otro" (= De todo un poco). */
export const RUBROS_COMUNES = ['indumentaria', 'calzado', 'cosmetica', 'alimentos', 'hogar', 'jugueteria', 'electronica', 'celulares', 'petshop'];
export const RUBRO_OTRO = 'detodo';

export const nombreDeRubro = (key: string) => (key === RUBRO_TURISMO ? NOMBRE_TURISMO : RUBROS.find((r) => r.key === key)?.label ?? key);

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Cómo dice la gente que trabaja en turismo. Van sin acentos y se buscan al principio de una palabra ("traslado" también
// es "traslados"; "turistic", "turístico" y "turística"). "Agencia" sola no está: también hay agencias de autos, de
// marketing o de quiniela. "Viaje" solo tampoco: lo dice quien vende valijas. "Destinos" sí ("quiero una tienda de
// destinos"): es como llaman a lo que cargan en su página; "destino" solo no, que también es el de un envío.
const PALABRAS_TURISMO = [
  'turismo', 'turistic', 'traslado', 'transfer', 'excursion', 'tour', 'agencia de viaje', 'empresa de viaje', 'agencia receptiva',
  'paseos guiados', 'guia de cataratas', 'pasajeros', 'destinos', 'remis', 'pagina de transporte',
];

// Las que también dice quien no hace traslados: "repuestos para taxi", "necesito un remisero"... Cuentan solo si no habla de
// vender productos ni de buscar uno (DE_OTRA_COSA). Con espacio al final van las que tienen que ser la palabra entera:
// "combi" sí, "combinado" no.
const PALABRAS_DE_QUIEN_MANEJA = ['taxi', 'chofer', 'combi ', 'combis ', 'minibus', 'llevo gente', 'llevo turistas', 'llevo personas', 'llevamos gente', 'llevamos turistas'];
const DE_OTRA_COSA = / (repuesto|autoparte|funda|cubreasiento|neumatico|cubierta|bateria|taller|mecanic|lavadero|lavado|escuela de|calcomania|ploteo|licencia|curso)|(busco|buscamos|necesito|necesitamos|contratar|pedir|tomar|tomo|pido) (a )?(un |una |el |la )?(taxi|chofer|combi|minibus)/;

const palabrasDe = (texto: string) => ` ${normalizar(texto).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** ¿Lo que escribió habla de turismo o traslados? Sin IA: por palabras. */
export function mencionaTurismo(texto: string | null | undefined): boolean {
  if (!texto) return false;
  const t = palabrasDe(texto);
  if (PALABRAS_TURISMO.some((p) => t.includes(` ${p}`))) return true;
  return PALABRAS_DE_QUIEN_MANEJA.some((p) => t.includes(` ${p}`)) && !vendeProductos(texto) && !DE_OTRA_COSA.test(t);
}

/**
 * ¿Alguien del EQUIPO dijo en la charla que su negocio es de turismo o traslados ("ya podés crear tu página de
 * transporte")? Vale más que lo que Orbi haya entendido. "Transporte" solo no alcanza: también es el de los envíos.
 */
export function elEquipoDiceTurismo(texto: string | null | undefined): boolean {
  if (!texto) return false;
  return mencionaTurismo(texto) || / (pagina|servicio|negocio|empresa|rubro|agencia) (de |del |para )?(tu |su )?transportes? /.test(palabrasDe(texto));
}

// Rubros que Órbita tiene o está armando como módulos aparte (Turnos, Gimnasio, Alquileres) y que el alta por WhatsApp
// NO crea: con lo de arriba quedaría una tienda de productos que no tiene nada que ver (pedido de Mateo, 18/12/2026). Si
// la persona pide uno de estos, Orbi le dice qué se puede crear hoy por acá, le pasa el pedido al equipo y no arranca
// ninguna tienda.
export type OtroRubro = 'turnos' | 'gimnasio' | 'alquileres';
export const OTROS_RUBROS: Record<OtroRubro, { nombre: string; pide: string; descripcion: string }> = {
  turnos: { nombre: 'Turnos', pide: 'un sistema de turnos', descripcion: 'atiende con turnos o citas (peluquería, barbería, estética, consultorio, profesionales)' },
  gimnasio: { nombre: 'Gimnasio', pide: 'la página de tu gimnasio', descripcion: 'tiene un gimnasio, un box de crossfit o un estudio de pilates o yoga, con clases, planes y alumnos' },
  alquileres: { nombre: 'Alquileres', pide: 'una página para tus alquileres o reservas', descripcion: 'alquila cabañas, departamentos, habitaciones u otras estadías, o canchas y salones por hora' },
};
const CLAVES_OTROS = Object.keys(OTROS_RUBROS) as OtroRubro[];
export const esOtroRubro = (k: string | null | undefined): k is OtroRubro => typeof k === 'string' && (CLAVES_OTROS as string[]).includes(k);

// Cómo lo dice la gente, sin acentos y al principio de una palabra. Van solo las que no se confunden con una tienda:
// "yoga" solo no está (también hay ropa de yoga), ni "peluquería" con productos (ver VENDE_PRODUCTOS).
const PALABRAS_OTROS_RUBROS: Record<OtroRubro, string[]> = {
  turnos: [
    'turno', 'barberia', 'barbero', 'peluqueria', 'peluquero', 'consultorio', 'manicur', 'kinesiolog', 'psicolog', 'odontolog',
    'dentista', 'nutricionist', 'centro de estetica', 'centro de masaje', 'sala de masaje', 'estudio de tatuaje', 'tattoo',
  ],
  gimnasio: ['mi gimnasio', 'un gimnasio', 'el gimnasio', 'mi gym', 'un gym', 'crossfit', 'estudio de pilates', 'estudio de yoga', 'clases de pilates', 'clases de yoga'],
  alquileres: [
    'alquiler', 'alquilo', 'alquilamos', 'cabana', 'departamentos temporario', 'hospedaje', 'hostel', 'mi hotel', 'un hotel', 'posada',
    'estadia', 'cancha', 'airbnb', 'salon de eventos', 'casa quinta',
  ],
};
// Si habla de vender productos, es una tienda aunque nombre el rubro ("vendo productos de peluquería", "ropa para el gym").
const VENDE_PRODUCTOS = ['vendo', 'vender', 'venta de', 'venden', 'producto', 'articulo', 'insumo', 'accesorio', 'ropa', 'indumentaria'];

export const vendeProductos = (texto: string | null | undefined): boolean => !!texto && VENDE_PRODUCTOS.some((p) => palabrasDe(texto).includes(` ${p}`));

/** La marca que pone la IA del bot de ventas cuando la persona trabaja en turismo o traslados (ver promptDeVentas). */
export const esMarcaDeTurismo = (respuesta: string | null | undefined): boolean => /\[\s*TURISMO\s*\]/i.test(respuesta ?? '');

/** ¿Pide un rubro que el alta por WhatsApp no crea (turnos, gimnasio, alquileres)? Sin IA: por palabras. Turismo no cuenta. */
export function otroRubroMencionado(texto: string | null | undefined): OtroRubro | null {
  if (!texto || mencionaTurismo(texto)) return null;
  if (vendeProductos(texto)) return null;
  const t = palabrasDe(texto);
  return CLAVES_OTROS.find((k) => PALABRAS_OTROS_RUBROS[k].some((p) => t.includes(` ${p}`))) ?? null;
}

/**
 * La marca que pone la IA del bot de ventas cuando la persona quiere otro rubro ("[OTRO_RUBRO:gimnasio]", ver
 * promptDeVentas): el rubro, o null si no está.
 */
export function otroRubroDeMarca(respuesta: string): OtroRubro | null {
  const k = respuesta.match(/\[\s*OTRO_RUBRO\s*:\s*([a-z]+)\s*\]/i)?.[1]?.toLowerCase();
  return esOtroRubro(k) ? k : null;
}

const CLAVES = new Set<string>([...RUBROS.map((r) => r.key), RUBRO_TURISMO, ...CLAVES_OTROS]);

// Palabras que la gente usa y no están en el nombre del rubro.
const SINONIMOS: Record<string, string[]> = {
  indumentaria: ['ropa', 'remera', 'jean', 'vestido', 'buzo', 'campera', 'lenceria', 'textil', 'moda', 'ropita'],
  calzado: ['zapatilla', 'zapato', 'sandalia', 'bota', 'ojota'],
  cosmetica: ['perfume', 'maquillaje', 'cosmetic', 'skincare', 'crema', 'belleza', 'unas', 'esmalte'],
  electronica: ['electronic', 'parlante', 'auricular', 'tv', 'televisor', 'consola'],
  ferreteria: ['herramienta', 'tornillo', 'pintura'],
  corralon: ['construccion', 'ladrillo', 'cemento', 'arena'],
  libreria: ['libro', 'cuaderno', 'escolar', 'papeleria'],
  jugueteria: ['juguete', 'regalo', 'regaleria', 'peluche', 'cotillon'],
  petshop: ['mascota', 'perro', 'gato', 'veterinari', 'alimento balanceado'],
  repuestos: ['repuesto', 'auto', 'moto', 'neumatico', 'lubricante'],
  joyeria: ['joya', 'anillo', 'aro', 'collar', 'pulsera', 'bijou', 'bisuteria', 'plata', 'oro', 'reloj'],
  muebleria: ['mueble', 'silla', 'mesa', 'colchon', 'sillon'],
  informatica: ['computadora', 'notebook', 'pc', 'impresora', 'informatic'],
  mayorista: ['mayorista', 'distribuidora', 'por mayor'],
  limpieza: ['limpieza', 'detergente', 'lavandina', 'jabon'],
  vivero: ['planta', 'flor', 'vivero', 'maceta', 'suculenta'],
  artistica: ['arte ', 'cuadro', 'pintura artistica', 'lienzo'],
  artesanias: ['artesan', 'ceramista', 'alfareria', 'macrame', 'atrapasuenos', 'tallado', 'hecho a mano', 'hechos a mano', 'hecha a mano', 'hechas a mano'],
  merceria: ['merceria', 'hilo', 'tela', 'lana', 'boton'],
  pasteleria: ['torta', 'pastel', 'reposteria', 'cupcake', 'budin', 'alfajor', 'dulce'],
  pesca: ['pesca', 'cana', 'anzuelo', 'reel'],
  deportes: ['deporte', 'fitness', 'gimnasio', 'pesa', 'suplemento', 'bici fija'],
  bebes: ['bebe', 'maternidad', 'panal', 'cochecito'],
  alimentos: ['comida', 'almacen', 'dietetica', 'alimento', 'bebida', 'vino', 'cerveza', 'yerba', 'cafe', 'snack'],
  celulares: ['celular', 'funda', 'cargador', 'accesorios de celular', 'telefono'],
  hogar: ['hogar', 'deco', 'bazar', 'cocina', 'vajilla', 'blanqueria', 'sabana', 'toalla'],
  bicicleteria: ['bicicleta', 'bici', 'ciclismo'],
};

/** Respaldo sin IA: los rubros cuyo nombre o sinónimos aparecen en el texto (hasta 3). */
export function rubrosPorPalabras(texto: string): string[] {
  // Turismo va solo: no se mezcla con rubros de tienda (es otro tipo de negocio).
  if (mencionaTurismo(texto)) return [RUBRO_TURISMO];
  // Lo mismo un rubro que el alta no crea: va solo, y el alta se corta ahí.
  const otro = otroRubroMencionado(texto);
  if (otro) return [otro];
  const t = ` ${normalizar(texto).replace(/[^a-z0-9 ]/g, ' ')} `;
  const encontrados: string[] = [];
  for (const r of RUBROS) {
    if (r.key === RUBRO_OTRO) continue;
    const palabras = [...normalizar(r.label).split(/[\s/]+/).filter((p) => p.length > 3), ...(SINONIMOS[r.key] ?? [])];
    if (palabras.some((p) => t.includes(` ${p}`))) encontrados.push(r.key);
    if (encontrados.length === 3) break;
  }
  return encontrados;
}

/**
 * Lo que se le pide a la IA. Contesta solo JSON con claves de la lista. Con Turnos abierto en el superadmin
 * (`conTurnos`), además decide si es una tienda o un negocio que da turnos (ver clasificacionDeRespuesta).
 */
export function promptDeRubros(conTurnos = false): string {
  const turismo = `Si no vende productos sino que ofrece traslados, transfers, excursiones, paseos o paquetes, lleva pasajeros (taxi, remís, chofer particular, combi o minibús), o es una agencia o un guía de turismo, respondé solo ["${RUBRO_TURISMO}"], sin ningún otro rubro.`;
  const filaTurismo = `- ${RUBRO_TURISMO}: ${NOMBRE_TURISMO} (traslados, taxis, remises, choferes, combis, excursiones y agencias de turismo; no es una tienda de productos)`;
  if (!conTurnos) {
    return [
      'Clasificás un negocio argentino en los rubros de una tienda online. Te paso lo que la persona dijo que vende.',
      'Elegí de 1 a 3 rubros de esta lista (los más importantes primero). Si no encaja en ninguno, usá "detodo".',
      turismo,
      ...CLAVES_OTROS.map((k) => `Si no vende productos y ${OTROS_RUBROS[k].descripcion}, respondé solo ["${k}"], sin ningún otro rubro.`),
      'Respondé SOLO con JSON, sin texto alrededor: {"rubros":["clave"]}',
      '',
      ...RUBROS.map((r) => `- ${r.key}: ${r.label} (${r.descripcion})`),
      filaTurismo,
    ].join('\n');
  }
  // Con Turnos abierto, "turnos" deja de ser un rubro que el alta no crea: lo decide el campo "tipo".
  const otros = CLAVES_OTROS.filter((k) => k !== 'turnos');
  return [
    'Clasificás un negocio argentino para crearle su cuenta en Órbita. Te paso lo que la persona contó de su negocio.',
    'Hay dos tipos de cuenta:',
    '- "tienda": vende productos (ropa, comida, celulares, cosméticos...).',
    '- "turnos": atiende a sus clientes con turno (barbería, uñas, pestañas, estética, consultorio, kinesiología, psicología, clases...).',
    'Si queda claro, elegí uno. Si podría ser cualquiera de los dos (por ejemplo "estética" o "uñas" sin decir si vende productos o atiende con turno), usá "ambiguo" y completá los dos campos con lo más probable.',
    `${turismo} Va como "tienda", con "turno": null.`,
    ...otros.map((k) => `Si no vende productos ni atiende con turno y ${OTROS_RUBROS[k].descripcion}, respondé solo ["${k}"] como "tienda", con "turno": null.`),
    'Respondé SOLO con JSON, sin texto alrededor: {"tipo":"tienda|turnos|ambiguo","rubros":["clave de tienda"],"turno":"clave de turnos o null"}',
    '',
    'Rubros de tienda (de 1 a 3, el más importante primero; si vende productos y no encaja en ninguno, "detodo"):',
    ...RUBROS.map((r) => `- ${r.key}: ${r.label} (${r.descripcion})`),
    filaTurismo,
    '',
    'Rubros de turnos (uno solo, el que más se parezca):',
    ...RUBROS_TURNOS.map((r) => `- ${r.key}: ${r.label} (${r.descripcion})`),
  ].join('\n');
}

// ── Turnos ──────────────────────────────────────────────────────────────────
// Con Turnos abierto, "¿a qué te dedicás?" puede terminar en una tienda o en un negocio de Turnos. La IA lo decide
// (promptDeRubros(true)); estas palabras son el respaldo si no contesta, y también avisan cuando alguien que da turnos
// escribe con Turnos apagado.

export const RUBROS_TURNOS_COMUNES = ['barberia', 'peluqueria', 'unas', 'pestanas', 'estetica', 'kinesio', 'psico', 'consulta'];
/** Los demás, en las páginas que siguen de la lista (WhatsApp muestra hasta 10 filas): así se llega a todos tocando. */
export const RUBROS_TURNOS_OTROS = RUBROS_TURNOS.map((r) => r.key).filter((k) => !RUBROS_TURNOS_COMUNES.includes(k));
export const nombreDeRubroTurnos = (key: string) => rubroTurnos(key)?.label ?? key;

const SINONIMOS_TURNOS: Record<string, string[]> = {
  // Con espacio al final, palabra entera: "barba" sí, "barbacoa" no.
  barberia: ['barberia', 'barbero', 'barber ', 'barba '],
  peluqueria: ['peluquer', 'peinado', 'coloracion', 'tintura', 'brushing'],
  estilista: ['estilista'],
  maquillaje: ['maquillaje', 'maquilladora', 'maquillo', 'makeup'],
  estetica: ['centro de estetica', 'cosmetologa', 'limpieza facial', 'tratamientos faciales', 'tratamientos corporales'],
  // "unas" sola también es "unas remeras": solo cuenta como uñas con lo que la rodea (o si es lo único que escribió).
  unas: ['de unas', 'las unas', 'unas esculpidas', 'unas acrilicas', 'unas de gel', 'manicur', 'kapping', 'esculpidas', 'semipermanente', 'nails'],
  pestanas: ['pestana', 'cejas', 'lashista', 'lifting'],
  depilacion: ['depilacion', 'depiladora', 'depilo', 'laser'],
  spa: ['spa ', 'masaje', 'masajista'],
  tatuajes: ['tatuaje', 'tatuador', 'tattoo', 'piercing'],
  consulta: ['medico', 'medica', 'doctor', 'doctora', 'consultorio', 'clinico'],
  'centro-medico': ['centro medico', 'policonsultorio'],
  clinica: ['clinica'],
  odonto: ['odontolog', 'dentista', 'odonto', 'ortodoncia'],
  'medicina-estetica': ['medicina estetica', 'botox', 'toxina botulinica', 'hialuronico'],
  kinesio: ['kinesio', 'kinesiolog', 'fisioterap', 'rehabilitacion'],
  psico: ['psicolog', 'psicoterap', 'psico', 'terapeuta', 'terapia'],
  nutricion: ['nutricion', 'nutricionista', 'dietista'],
  podologia: ['podolog', 'podologa'],
  fono: ['fonoaudiolog', 'fono'],
  'medicina-alternativa': ['medicina alternativa', 'acupuntura', 'reiki', 'homeopat', 'reflexolog'],
  electro: ['electroestimulacion', 'electrodos', 'ems '],
  clases: ['clases', 'profesora', 'profesor', 'profe', 'apoyo escolar', 'maestra particular'],
};

// "Consultorio" y "clínica" los dice cualquiera de salud ("clínica odontológica", "centro médico"): se miran al final.
const GENERICOS_DE_SALUD = ['clinica', 'consulta'];
const EN_ORDEN = [...RUBROS_TURNOS.map((r) => r.key).filter((k) => !GENERICOS_DE_SALUD.includes(k)), ...GENERICOS_DE_SALUD];

/** Respaldo sin IA para Turnos: el rubro cuyo nombre o sinónimos aparecen en el texto, o null. */
export function rubroTurnosPorPalabras(texto: string): string | null {
  const t = ` ${normalizar(texto).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ')} `;
  if (t.trim() === 'unas') return 'unas';
  for (const key of EN_ORDEN) {
    if ((SINONIMOS_TURNOS[key] ?? []).some((p) => t.includes(` ${p}`))) return key;
  }
  return null;
}

/** Cómo quedó clasificado lo que contó: tienda (con sus rubros), turnos (con su rubro), ambiguo (los dos) o nada. */
export type Clasificacion =
  | { tipo: 'tienda'; rubros: string[] }
  | { tipo: 'turnos'; turno: string }
  | { tipo: 'ambiguo'; rubros: string[]; turno: string }
  | { tipo: 'nada' };

/** Lo que contestó la IA con promptDeRubros(true). Acepta también el formato viejo ({"rubros":[...]}): es una tienda. */
export function clasificacionDeRespuesta(respuesta: string): Clasificacion {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return { tipo: 'nada' };
  try {
    const r = JSON.parse(json) as { tipo?: unknown; turno?: unknown };
    // "turnos" como rubro que el alta no crea no cuenta acá: con Turnos abierto lo dice el campo "tipo".
    const rubros = rubrosDeRespuesta(json).filter((k) => k !== RUBRO_OTRO && k !== 'turnos');
    const turno = typeof r.turno === 'string' && rubroTurnos(r.turno) ? r.turno : null;
    if (r.tipo === 'turnos' && turno) return { tipo: 'turnos', turno };
    if (r.tipo === 'ambiguo' && turno) return { tipo: 'ambiguo', rubros, turno };
    // "detodo" sola no es un rubro: si es lo único, que elija de la lista.
    return rubros.length ? { tipo: 'tienda', rubros } : { tipo: 'nada' };
  } catch {
    return { tipo: 'nada' };
  }
}

/** Respaldo sin IA: las palabras de los dos catálogos. Si aparecen las de los dos ("hago uñas": esmaltes o manicura), es ambiguo. */
export function clasificacionPorPalabras(texto: string): Clasificacion {
  // Con Turnos abierto, las palabras de turnos ("barbería", "consultorio") las lee el catálogo de Turnos, no la lista de
  // rubros que el alta no crea. Turismo, gimnasio y alquileres sí siguen yendo solos, como sin Turnos.
  const rubros = rubrosPorPalabras(texto).filter((k) => k !== 'turnos');
  if (rubros.length === 1 && (rubros[0] === RUBRO_TURISMO || esOtroRubro(rubros[0]))) return { tipo: 'tienda', rubros };
  const turno = rubroTurnosPorPalabras(texto);
  if (turno && rubros.length) return { tipo: 'ambiguo', rubros, turno };
  if (turno) return { tipo: 'turnos', turno };
  return rubros.length ? { tipo: 'tienda', rubros } : { tipo: 'nada' };
}

/** Las claves válidas de lo que contestó la IA (sin repetidas, hasta 3), o [] si no se entiende. */
export function rubrosDeRespuesta(respuesta: string): string[] {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return [];
  try {
    const valor = (JSON.parse(json) as { rubros?: unknown }).rubros;
    if (!Array.isArray(valor)) return [];
    const claves = [...new Set(valor.filter((x): x is string => typeof x === 'string' && CLAVES.has(x)))];
    if (claves.includes(RUBRO_TURISMO)) return [RUBRO_TURISMO];
    const otro = claves.find(esOtroRubro);
    return otro ? [otro] : claves.slice(0, 3);
  } catch {
    return [];
  }
}

/** "Mi Tienda Lucía!" → "mitiendalucia": lo que se escribe como link, sin acentos, espacios ni símbolos. */
export function aSubdominio(texto: string): string {
  return normalizar(texto)
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\.orbita\.site.*$/, '')
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 63);
}

// Nombres que no se aceptan: los que se hacen pasar por Órbita y algunos insultos obvios. La moderación de verdad es
// la del directorio (las tiendas nuevas pasan por ahí como siempre); esto es solo el primer filtro.
// Palabra entera ("computadora" no es "puta", "pijama" no es "pija").
const PROHIBIDAS = ['orbita', 'admin', 'soporte', 'mercadopago', 'mercado pago', 'puta', 'puto', 'mierda', 'pija', 'concha', 'nazi', 'cocaina', 'marihuana'];

export function nombrePermitido(nombre: string): boolean {
  const t = normalizar(nombre);
  return !PROHIBIDAS.some((p) => new RegExp(`\\b${p}\\b`).test(t));
}
