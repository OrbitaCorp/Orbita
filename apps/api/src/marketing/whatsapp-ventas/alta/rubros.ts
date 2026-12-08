import { TIENDA_SUBRUBROS } from '../../../onboarding/onboarding.service';

// El rubro en el alta por WhatsApp. Los rubros de tienda son 28 y una lista de WhatsApp muestra hasta 10 filas: por eso
// se pregunta "¿qué vendés?" en texto libre y la IA lo traduce a la lista cerrada (con estas palabras como respaldo si la
// IA no contesta). Si no sale nada, se muestran los más comunes.

export interface Rubro {
  key: string;
  label: string;
  descripcion: string;
}

export const RUBROS: readonly Rubro[] = TIENDA_SUBRUBROS.map((r) => ({ key: r.key, label: r.label, descripcion: r.descripcion }));
const CLAVES = new Set(RUBROS.map((r) => r.key));

/** Los 9 que se ofrecen en la lista, más "Otro" (= De todo un poco). */
export const RUBROS_COMUNES = ['indumentaria', 'calzado', 'cosmetica', 'alimentos', 'hogar', 'jugueteria', 'electronica', 'celulares', 'petshop'];
export const RUBRO_OTRO = 'detodo';

export const nombreDeRubro = (key: string) => RUBROS.find((r) => r.key === key)?.label ?? key;

export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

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
  joyeria: ['joya', 'anillo', 'aro', 'collar', 'pulsera', 'bijou', 'plata', 'oro', 'reloj'],
  muebleria: ['mueble', 'silla', 'mesa', 'colchon', 'sillon'],
  informatica: ['computadora', 'notebook', 'pc', 'impresora', 'informatic'],
  mayorista: ['mayorista', 'distribuidora', 'por mayor'],
  limpieza: ['limpieza', 'detergente', 'lavandina', 'jabon'],
  vivero: ['planta', 'flor', 'vivero', 'maceta', 'suculenta'],
  artistica: ['arte', 'cuadro', 'pintura artistica', 'lienzo', 'artesania'],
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

/** Lo que se le pide a la IA. Contesta solo JSON con claves de la lista. */
export function promptDeRubros(): string {
  return [
    'Clasificás un negocio argentino en los rubros de una tienda online. Te paso lo que la persona dijo que vende.',
    'Elegí de 1 a 3 rubros de esta lista (los más importantes primero). Si no encaja en ninguno, usá "detodo".',
    'Respondé SOLO con JSON, sin texto alrededor: {"rubros":["clave"]}',
    '',
    ...RUBROS.map((r) => `- ${r.key}: ${r.label} (${r.descripcion})`),
  ].join('\n');
}

/** Las claves válidas de lo que contestó la IA (sin repetidas, hasta 3), o [] si no se entiende. */
export function rubrosDeRespuesta(respuesta: string): string[] {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return [];
  try {
    const valor = (JSON.parse(json) as { rubros?: unknown }).rubros;
    if (!Array.isArray(valor)) return [];
    return [...new Set(valor.filter((x): x is string => typeof x === 'string' && CLAVES.has(x)))].slice(0, 3);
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
