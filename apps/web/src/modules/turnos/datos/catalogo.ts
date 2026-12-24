// Catálogo online de Turnos (Avanzado → Catálogo online): los productos que el
// negocio vende en el local (una barbería: pomadas, aceite de barba, shampoo) y
// muestra en su sitio de reservas. Es una vidriera: sin carrito ni pago online.
// El cliente lo pide por WhatsApp y lo retira en el local o se lo llevan en su
// próximo turno.
//
// No es la Tienda de Órbita (el módulo de ventas, con sus tablas de productos):
// es algo liviano que vive en la config de Turnos, en `datos.publico.catalogo`
// (ReservaConfig.datos, JSON libre). Como está en `publico`, la API lo manda tal
// cual en la config pública (configPublicaDto → datosPublicos) y el sitio lo lee
// de ahí: no hizo falta tocar la API.
//
// Ojo con el tamaño: la API acepta `datos` entero hasta MAX_DATOS_CONFIG
// caracteres (apps/api/src/reservas/dto/comunes.dto.ts), y ahí también viven el
// equipo, los mensajes y la apariencia. Por eso los topes de abajo son chicos, y
// el panel mide antes de guardar (entraEnDatos).
//
// Lo que se lee se valida campo por campo, como el resto de `datos`
// (origen/datosConfig.ts): un producto sin nombre o sin precio se descarta; lo
// opcional que no tiene la forma esperada (una foto que no es una URL https, una
// categoría vacía) queda afuera; los textos largos se recortan al tope.
import type { RubroTurnos } from '@/modules/turnos/datos'

export interface ProductoCatalogo {
  id: string
  nombre: string
  /** En pesos, enteros. */
  precio: number
  /** Una línea corta: qué es o para qué sirve. */
  descripcion?: string
  /** URL pública (https) de la foto subida. */
  foto?: string
  categoria?: string
  /** Si está en false no se muestra en el sitio (se quedó sin stock, por ejemplo). */
  disponible: boolean
}

export interface Catalogo {
  /** El interruptor de la función: apagado, el sitio no muestra nada. */
  activo: boolean
  productos: ProductoCatalogo[]
}

export const LIMITES_CATALOGO = {
  productos: 20,
  nombre: 60,
  descripcion: 140,
  categoria: 30,
  /** Las URLs de las fotos subidas rondan los 150 caracteres. */
  foto: 400,
  precio: 99_999_999,
} as const

/** Tope del `datos` de la config en la API (MAX_DATOS_CONFIG en apps/api/src/reservas/dto/comunes.dto.ts). */
export const MAX_DATOS_CONFIG = 60_000

export const CATALOGO_VACIO: Catalogo = { activo: false, productos: [] }

// ─── Rubros ───────────────────────────────────────────────────────────────────

/**
 * Donde vender productos no es lo habitual: no aparece ni en el hub. En el resto de salud sí (24/12: una podóloga vende
 * cremas; una nutricionista, viandas). La API tiene la misma lista (SIN_CATALOGO en onboarding/rubros-turnos.ts; un test
 * las compara): con ella Orbi sabe si ese negocio muestra productos.
 */
const SIN_CATALOGO = ['consulta', 'centro-medico', 'clinica', 'psico', 'fono']
export const ofreceCatalogo = (r: Pick<RubroTurnos, 'key'>) => !SIN_CATALOGO.includes(r.key)

const RECOMENDADO_EN = ['barberia', 'peluqueria', 'estilista', 'maquillaje', 'estetica', 'unas', 'pestanas', 'spa', 'tatuajes', 'depilacion']

/** Donde vender productos en el local es lo de todos los días. */
export const recomiendaCatalogo = (r: Pick<RubroTurnos, 'key'>) => ofreceCatalogo(r) && RECOMENDADO_EN.includes(r.key)

// ─── Lectura ──────────────────────────────────────────────────────────────────

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null)

/** Un texto recortado al tope; vacío o que no es texto, undefined. */
function texto(x: unknown, tope: number): string | undefined {
  if (typeof x !== 'string') return undefined
  const t = x.trim().replace(/\s+/g, ' ')
  return t ? t.slice(0, tope).trim() : undefined
}

/** Solo URLs https (las de la subida de imágenes). Una data URL o cualquier otra cosa no va al sitio. */
export function fotoValida(x: unknown): string | undefined {
  if (typeof x !== 'string') return undefined
  const u = x.trim()
  return u.length <= LIMITES_CATALOGO.foto && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : undefined
}

/** Un precio en pesos enteros, de 0 al tope. Lo demás, undefined. */
export function precioValido(x: unknown): number | undefined {
  if (typeof x !== 'number' || !Number.isFinite(x)) return undefined
  const n = Math.round(x)
  return n >= 0 && n <= LIMITES_CATALOGO.precio ? n : undefined
}

/** Un producto con la forma esperada, o null si no sirve (sin nombre o sin precio). */
export function leerProducto(x: unknown, i = 0): ProductoCatalogo | null {
  const p = obj(x)
  if (!p) return null
  const nombre = texto(p.nombre, LIMITES_CATALOGO.nombre)
  const precio = precioValido(p.precio)
  if (!nombre || precio === undefined) return null
  const id = typeof p.id === 'string' && /^[\w-]{1,40}$/.test(p.id) ? p.id : `p${i + 1}`
  const descripcion = texto(p.descripcion, LIMITES_CATALOGO.descripcion)
  const categoria = texto(p.categoria, LIMITES_CATALOGO.categoria)
  const foto = fotoValida(p.foto)
  return {
    id, nombre, precio,
    ...(descripcion ? { descripcion } : {}),
    ...(foto ? { foto } : {}),
    ...(categoria ? { categoria } : {}),
    disponible: p.disponible !== false,
  }
}

/** El catálogo de un `publico` (la config pública que lee el sitio). Nunca falla. */
export function leerCatalogoPublico(publico: unknown): Catalogo {
  const c = obj(obj(publico)?.catalogo)
  if (!c) return { ...CATALOGO_VACIO }
  const productos: ProductoCatalogo[] = []
  const ids = new Set<string>()
  for (const [i, x] of (Array.isArray(c.productos) ? c.productos : []).entries()) {
    if (productos.length >= LIMITES_CATALOGO.productos) break
    const p = leerProducto(x, i)
    if (!p) continue
    // Dos con el mismo id se pisarían en la pantalla: el segundo pasa a tener uno propio.
    if (ids.has(p.id)) p.id = `${p.id}-${i + 1}`
    ids.add(p.id)
    productos.push(p)
  }
  return { activo: c.activo === true, productos }
}

/** El catálogo de `datos` de la config de Turnos (el campo entero, como lo da el panel). */
export const leerCatalogo = (datos: unknown): Catalogo => leerCatalogoPublico(obj(datos)?.publico)

/** Lo que se muestra en el sitio: nada si está apagado; si no, los disponibles. */
export const productosVisibles = (c: Catalogo | null | undefined): ProductoCatalogo[] =>
  c?.activo ? c.productos.filter(p => p.disponible) : []

/** Los visibles por categoría, en el orden en que aparece cada una. Los sin categoría van juntos, al final. */
export function porCategoria(productos: ProductoCatalogo[]): { categoria: string | null; productos: ProductoCatalogo[] }[] {
  const grupos = new Map<string | null, ProductoCatalogo[]>()
  for (const p of productos) {
    const k = p.categoria ?? null
    grupos.set(k, [...(grupos.get(k) ?? []), p])
  }
  const sin = grupos.get(null)
  grupos.delete(null)
  return [...[...grupos].map(([categoria, productos]) => ({ categoria, productos })), ...(sin ? [{ categoria: null, productos: sin }] : [])]
}

/** Si el `datos` que se va a mandar entra en el tope de la API. */
export const entraEnDatos = (datos: unknown) => JSON.stringify(datos).length <= MAX_DATOS_CONFIG

// ─── Textos ───────────────────────────────────────────────────────────────────

export const precioCatalogo = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

// Sustantivos femeninos que no terminan en "a" y masculinos que sí: los que
// pueden aparecer en un catálogo de este tipo.
const FEMENINOS = new Set(['base', 'sal', 'loción', 'locion', 'leche', 'piel', 'miel', 'flor', 'gift'])
const MASCULINOS = new Set(['día', 'dia', 'agua', 'mapa', 'sistema', 'aroma', 'kit', 'set', 'pack'])

/**
 * "el", "la", "los" o "las" para el nombre de un producto, mirando la primera
 * palabra. Es una aproximación (el castellano no se deja del todo): sirve para
 * que el mensaje de WhatsApp se lea natural en los casos comunes.
 */
export function articuloDe(nombre: string): 'el' | 'la' | 'los' | 'las' {
  const palabra = nombre.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  if (MASCULINOS.has(palabra)) return 'el'
  if (FEMENINOS.has(palabra)) return 'la'
  // Un plural de las excepciones: "sales" → "sal", "bases" → "base".
  if (palabra.endsWith('s')) {
    const singular = [palabra.slice(0, -1), palabra.slice(0, -2)]
    if (singular.some(s => FEMENINOS.has(s))) return 'las'
    if (singular.some(s => MASCULINOS.has(s))) return 'los'
  }
  if (/as$/.test(palabra)) return 'las'
  if (/(os|es)$/.test(palabra)) return 'los'
  if (/(a|ión|ion|dad|tud|umbre)$/.test(palabra)) return 'la'
  return 'el'
}

/** El mensaje que arma el botón "Pedirlo por WhatsApp". */
export const mensajePedido = (p: Pick<ProductoCatalogo, 'nombre' | 'precio'>) =>
  `Hola, quiero ${articuloDe(p.nombre)} ${p.nombre} (${precioCatalogo(p.precio)}) que vi en tu página`

export const LINEA_RETIRO = 'Lo retirás en el local o te lo llevás en tu próximo turno.'

// ─── Ejemplos por rubro ───────────────────────────────────────────────────────
// Para la demo y para arrancar: la pantalla los ofrece con "Cargar ejemplos".
// Precios de vidriera en pesos; sin fotos (el sitio muestra un ícono).

type Ejemplo = [nombre: string, precio: number, descripcion: string, categoria?: string]

const EJEMPLOS: Record<string, Ejemplo[]> = {
  barberia: [
    ['Pomada mate', 12000, 'Fijación fuerte y terminación sin brillo.', 'Peinado'],
    ['Aceite para barba', 9500, 'Suaviza y da brillo. Aroma a madera.', 'Barba'],
    ['Shampoo para barba', 8500, 'Limpia sin resecar la piel.', 'Barba'],
  ],
  peluqueria: [
    ['Shampoo nutritivo', 11000, 'Para cabello seco o con color.', 'Lavado'],
    ['Máscara capilar', 14500, 'Hidratación profunda en 5 minutos.', 'Tratamiento'],
    ['Protector térmico', 9800, 'Antes de la planchita o el secador.', 'Peinado'],
  ],
  estilista: [
    ['Shampoo sin sal', 10500, 'Cuida el color y los alisados.'],
    ['Sérum de puntas', 9000, 'Sella las puntas y da brillo.'],
  ],
  maquillaje: [
    ['Fijador de maquillaje', 13500, 'Hace que dure toda la noche.'],
    ['Labial líquido mate', 8900, 'Larga duración, varios tonos.'],
    ['Set de brochas', 21000, 'Cinco brochas esenciales con estuche.'],
  ],
  estetica: [
    ['Crema hidratante facial', 18500, 'Uso diario, piel normal a seca.', 'Rostro'],
    ['Protector solar FPS 50', 16000, 'Textura liviana, no deja brillo.', 'Rostro'],
    ['Sérum de vitamina C', 22000, 'Unifica el tono y da luminosidad.', 'Rostro'],
  ],
  unas: [
    ['Esmalte semipermanente', 7500, 'Más de 30 colores. Preguntá por el tuyo.', 'Esmaltes'],
    ['Aceite de cutículas', 4800, 'Hidrata y hace durar más el esmaltado.', 'Cuidado'],
    ['Lima de vidrio', 3500, 'No abre la uña. Se lava y dura años.', 'Cuidado'],
  ],
  pestanas: [
    ['Sérum de pestañas', 15000, 'Fortalece y ayuda al crecimiento.'],
    ['Cepillo para extensiones', 2500, 'Para peinarlas todos los días.'],
  ],
  depilacion: [
    ['Crema post depilación', 8200, 'Calma la piel y evita la irritación.'],
    ['Exfoliante corporal', 9600, 'Previene los pelos encarnados.'],
  ],
  spa: [
    ['Aceite de masajes', 12500, 'Almendras y lavanda.'],
    ['Vela aromática', 9900, 'La misma fragancia de nuestras cabinas.'],
    ['Sales de baño', 7800, 'Para relajarte en casa.'],
  ],
  tatuajes: [
    ['Crema de cuidado post tatuaje', 9500, 'Para las primeras semanas de cicatrización.'],
    ['Jabón neutro', 4200, 'El indicado para lavar el tatuaje nuevo.'],
  ],
  podologia: [
    ['Crema para pies secos', 9500, 'Hidrata talones y zonas ásperas.', 'Cuidado'],
    ['Plantillas de gel', 14000, 'Alivian la pisada. Varios talles.', 'Descanso'],
    ['Separadores de dedos', 4500, 'De silicona, lavables.', 'Descanso'],
  ],
  'medicina-estetica': [
    ['Protector solar FPS 50', 16000, 'Textura liviana, para todos los días.', 'Rostro'],
    ['Sérum de vitamina C', 22000, 'Unifica el tono y da luminosidad.', 'Rostro'],
    ['Crema hidratante facial', 18500, 'Uso diario, piel normal a seca.', 'Rostro'],
  ],
  kinesio: [
    ['Banda elástica', 6500, 'Para hacer los ejercicios en casa.'],
    ['Compresa de frío y calor', 9800, 'Reutilizable, va al freezer o al microondas.'],
    ['Pelota de masajes', 5500, 'Para aflojar espalda y pies.'],
  ],
  nutricion: [
    ['Vianda saludable', 7500, 'Porción individual, lista para calentar.'],
    ['Recetario', 9000, 'Treinta recetas simples para la semana.'],
    ['Mix de frutos secos', 5200, 'Bolsa de 250 gramos.'],
  ],
  odonto: [
    ['Cepillo de dientes suave', 3500, 'Cerdas finas, cuida las encías.'],
    ['Hilo dental', 2800, 'Encerado, 50 metros.'],
    ['Irrigador bucal', 45000, 'Portátil y recargable.'],
  ],
  'medicina-alternativa': [
    ['Aceite esencial de lavanda', 8900, 'Frasco de 10 ml.'],
    ['Sahumerios', 3200, 'Caja de 12 varillas.'],
    ['Vela de soja', 9900, 'Aroma suave, para relajarte en casa.'],
  ],
  electro: [
    ['Bebida isotónica', 2500, 'Para después de la sesión.'],
    ['Banda elástica', 6500, 'Para seguir entrenando en casa.'],
  ],
  clases: [
    ['Cuadernillo de ejercicios', 6000, 'El material que usamos en clase.'],
  ],
}

/** Productos de ejemplo del rubro (los genéricos si el rubro no tiene propios). */
export function ejemplosCatalogo(r: Pick<RubroTurnos, 'key'>): ProductoCatalogo[] {
  const lista = EJEMPLOS[r.key] ?? [['Producto de ejemplo', 10000, 'Lo que vendés en el local.']]
  return lista.map(([nombre, precio, descripcion, categoria], i) => ({
    id: `ej${i + 1}`, nombre, precio, descripcion, ...(categoria ? { categoria } : {}), disponible: true,
  }))
}
