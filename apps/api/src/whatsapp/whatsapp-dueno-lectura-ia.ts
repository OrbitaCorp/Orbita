import { nuevoProgresoDelTurno, sumarConsumo } from '../orbi/turno/motor-de-turno';
import { metricas, type MetricasDelTurno } from './whatsapp-dueno-turno';
import type { LlmAdapter, LlmMessage, LlmToolDefinition, LlmUsage } from '../orbi/llm/llm-adapter.interface';
import { CAMPOS_DE_COLUMNA, muestraDeTabla, type CampoDeColumna, type Mapeo, type ProductoLeido, type Tabla } from '../products/importacion/tabla-libre';

// Lo único que hace la IA en la carga masiva por WhatsApp (pedido del usuario, 14/12/2026): decir qué es cada columna de una
// planilla que NO es la plantilla, o sacar los productos de una lista escrita a mano o de un texto largo. Todo lo demás (pasar a
// productos, la ganancia, juntar variantes, validar) es código común (products/importacion/tabla-libre.ts) y la misma validación de
// la importación del panel, así que un error de la IA no puede crear nada raro: como mucho, el resumen sale con errores y el dueño
// no toca "Importar".

/** Un texto de hasta esto se lee; más largo, que lo mande en partes o en Excel. */
export const MAX_CARACTERES_DE_LISTA = 15_000;
/** Se le pasa a la IA de a pedazos de este largo (cortados en un renglón): la respuesta de cada llamada tiene un tope de tokens. */
const PEDAZO = 2_500;
export const MAX_PRODUCTOS_DE_TEXTO = 150;
const ESPERA_MS = 60_000;

type Llm = Pick<LlmAdapter, 'streamChat'>;

/** Un precio escrito como se escribe: $15.000, 15000, 15 mil, 15k. */
const PRECIO = /\$\s?\d|\b\d{1,3}(\.\d{3})+\b|\b\d{4,}\b|\b\d+([.,]\d+)?\s?(mil|k|lucas)\b/i;

/**
 * ¿Es una lista de productos para cargar? Tres renglones o más con un precio, o un texto largo con varios precios y algo de
 * "productos". Una orden suelta ("subí 10% las remeras") no llega a esto.
 */
export function pareceListaDeProductos(t: string, o: { estricto?: boolean } = {}): boolean {
  const renglones = t.split(/\r?\n/).filter((l) => l.trim());
  const conPrecio = renglones.filter((l) => PRECIO.test(l)).length;
  if (conPrecio >= 3) return true;
  // Con un producto a medio armar, un mensaje largo con precio, precio anterior y costo es de ESE producto.
  if (o.estricto) return false;
  const precios = t.match(new RegExp(PRECIO.source, 'gi'))?.length ?? 0;
  return t.length >= 300 && precios >= 3 && /\b(productos?|cargar?|carg[aá]|stock|talles?|precios?)\b/i.test(t);
}

export interface ResultadoDeIa<T> {
  valor: T | null;
  usos: LlmUsage[];
}

/** Una llamada que tiene que terminar en la herramienta `herramienta`: devuelve sus argumentos (o null si no la llamó). */
async function llamar(llm: Llm, modelo: string | undefined, sistema: string, usuario: string, herramienta: LlmToolDefinition): Promise<ResultadoDeIa<Record<string, unknown>>> {
  const messages: LlmMessage[] = [
    { role: 'system', content: sistema },
    { role: 'user', content: usuario },
  ];
  const usos: LlmUsage[] = [];
  let valor: Record<string, unknown> | null = null;
  for await (const ev of llm.streamChat({ messages, tools: [herramienta], model: modelo, signal: AbortSignal.timeout(ESPERA_MS) })) {
    if (ev.type === 'tool_call' && ev.call.name === herramienta.name && !valor) valor = ev.call.arguments;
    if (ev.type === 'usage') usos.push(ev.usage);
  }
  return { valor, usos };
}

// ─── Qué es cada columna ─────────────────────────────────────────────────────

const HERRAMIENTA_COLUMNAS: LlmToolDefinition = {
  name: 'columnas',
  description: 'Dice qué es cada columna de la planilla.',
  parameters: {
    type: 'object',
    properties: {
      fila_de_titulos: { type: 'integer', description: 'Número de la fila con los títulos (1 = la primera). 0 si no tiene títulos y los datos empiezan en la fila 1.' },
      columnas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            columna: { type: 'integer', description: 'Número de columna (A = 1, B = 2…)' },
            campo: { type: 'string', enum: [...CAMPOS_DE_COLUMNA] },
          },
          required: ['columna', 'campo'],
        },
      },
      nombre_variante1: { type: 'string', description: 'Solo si hay una columna valor_variante1: cómo se llama esa variante (Talle, Color…)' },
      nombre_variante2: { type: 'string', description: 'Solo si hay una columna valor_variante2' },
      categoria_para_todos: { type: 'string', description: 'Solo si el dueño dijo en qué categoría van todos' },
      ganancia_para_todos: { type: 'number', description: 'Solo si el dueño dijo un porcentaje de ganancia sobre el costo para todos (40 = 40%)' },
    },
    required: ['fila_de_titulos', 'columnas'],
  },
};

const SISTEMA_COLUMNAS = `Te pasan las primeras filas de una planilla de productos de una tienda (cada celda con su letra y número de columna). Decí qué es cada columna con la herramienta "columnas". Campos:
- nombre: el nombre o la descripción corta del producto (obligatorio: si hay dos candidatas, la más corta y descriptiva).
- categoria, descripcion (texto largo), estado (publicado/borrador/activo).
- precio: precio de VENTA al público. costo: lo que le cuesta al dueño (precio de compra, costo, mayorista). ganancia: un porcentaje de ganancia o margen.
- stock: cantidad, unidades, existencias.
- variante1 + valores1 (y variante2 + valores2): cuando una columna tiene el NOMBRE de la variante y otra la lista de valores separados por coma.
- valor_variante1 / valor_variante2: cuando cada fila es UNA variante (una columna "Talle" con "M" en una fila y "L" en la siguiente, con el mismo producto repetido). Decí también nombre_variante1/2.
- Una columna "Talles" o "Colores" con varios valores separados por coma en la misma celda: es valores1 (o valores2) y la variante se llama como la columna: poné también nombre_variante1 con ese nombre.
- ignorar: código, SKU, proveedor, fotos, links, totales, y todo lo que no sea de los anteriores.
Si el dueño dijo algo para todos ("van en Ropa", "ponele 40% de ganancia"), usá categoria_para_todos o ganancia_para_todos. No inventes columnas que no están.`;

export async function mapearColumnas(p: { llm: Llm; modelo?: string; tabla: Tabla; pistas: string }): Promise<ResultadoDeIa<Mapeo>> {
  const usuario = `${p.pistas.trim() ? `Lo que escribió el dueño: "${p.pistas.trim().slice(0, 500)}"\n\n` : ''}${muestraDeTabla(p.tabla)}`;
  const r = await llamar(p.llm, p.modelo, SISTEMA_COLUMNAS, usuario, HERRAMIENTA_COLUMNAS);
  return { valor: r.valor ? mapeoValido(r.valor, anchoDe(p.tabla)) : null, usos: r.usos };
}

const anchoDe = (t: Tabla) => t.slice(0, 50).reduce((n, f) => Math.max(n, f.length), 0);

/** Lo que dijo la IA, pasado por el filtro: columnas que existen, campos conocidos, cada campo una sola vez. */
export function mapeoValido(a: Record<string, unknown>, ancho: number): Mapeo | null {
  const campos = new Set<string>(CAMPOS_DE_COLUMNA);
  const usados = new Set<string>();
  const columnas: Mapeo['columnas'] = [];
  for (const c of Array.isArray(a.columnas) ? a.columnas : []) {
    const col = Number((c as { columna?: unknown }).columna);
    const campo = String((c as { campo?: unknown }).campo ?? '');
    if (!Number.isInteger(col) || col < 1 || col > ancho || !campos.has(campo) || campo === 'ignorar' || usados.has(campo)) continue;
    usados.add(campo);
    columnas.push({ columna: col, campo: campo as CampoDeColumna });
  }
  if (!usados.has('nombre')) return null;
  // "Talles: S, M, L" en una celda sin una columna con el nombre de la variante: el nombre lo dijo la IA.
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : undefined);
  const fila = Number(a.fila_de_titulos);
  const ganancia = Number(a.ganancia_para_todos);
  return {
    filaDeTitulos: Number.isInteger(fila) && fila >= 0 && fila <= 20 ? fila : 1,
    columnas,
    ...(texto(a.nombre_variante1) ? { nombreVariante1: texto(a.nombre_variante1) } : {}),
    ...(texto(a.nombre_variante2) ? { nombreVariante2: texto(a.nombre_variante2) } : {}),
    ...(texto(a.categoria_para_todos) ? { categoriaParaTodos: texto(a.categoria_para_todos) } : {}),
    ...(Number.isFinite(ganancia) && ganancia > 0 && ganancia < 1000 ? { gananciaParaTodos: ganancia } : {}),
  };
}

// ─── Productos de un texto ───────────────────────────────────────────────────

const HERRAMIENTA_PRODUCTOS: LlmToolDefinition = {
  name: 'productos',
  description: 'Los productos que aparecen en el texto, en el orden en que aparecen.',
  parameters: {
    type: 'object',
    properties: {
      productos: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            nombre: { type: 'string' },
            precio: { type: 'number', description: 'Precio de venta. "15 mil" = 15000. Vacío si no lo dijo.' },
            costo: { type: 'number', description: 'Solo si dijo cuánto le cuesta' },
            ganancia: { type: 'number', description: 'Solo si dijo un % de ganancia sobre el costo para ESTE producto (40 = 40%)' },
            stock: { type: 'integer', description: 'Unidades. Con variantes: las de CADA variante, si es la misma cantidad para todas.' },
            categoria: { type: 'string', description: 'Solo si la dijo o es un título de sección del texto ("REMERAS:")' },
            descripcion: { type: 'string' },
            variantes: {
              type: 'array',
              description: 'Hasta 2: por ejemplo Talle con S, M, L y Color con Rojo, Azul',
              items: { type: 'object', properties: { nombre: { type: 'string' }, valores: { type: 'array', items: { type: 'string' } } }, required: ['nombre', 'valores'] },
            },
            stock_por_variante: {
              type: 'array',
              description: 'Solo si dijo un stock distinto por variante ("3 S, 5 M"): cada combinación con sus valores y su stock',
              items: { type: 'object', properties: { valores: { type: 'array', items: { type: 'string' } }, stock: { type: 'integer' } }, required: ['valores', 'stock'] },
            },
          },
          required: ['nombre'],
        },
      },
      categoria_para_todos: { type: 'string', description: 'Solo si dijo en qué categoría van todos' },
      ganancia_para_todos: { type: 'number', description: 'Solo si dijo un % de ganancia sobre el costo para todos (40 = 40%)' },
    },
    required: ['productos'],
  },
};

const SISTEMA_PRODUCTOS = `Te pasan un texto del dueño de una tienda con productos para cargar (una lista del bloc de notas, un mensaje largo, lo que sea). Sacá TODOS los productos con la herramienta "productos", sin saltear ninguno y sin inventar datos:
- Un producto con talles o colores es UN producto con variantes, no uno por talle. "Remera lisa S M L negra y blanca $15000" = Remera lisa, variantes Talle (S, M, L) y Color (Negra, Blanca), precio 15000.
- Números como número: "15 mil" o "15k" = 15000, "$ 15.500" = 15500.
- Si da precio de costo y de venta, el de venta es precio. Si da solo el costo y un % de ganancia, poné costo y ganancia (no calcules el precio).
- Un título de sección ("BUZOS:", "Accesorios") es la categoría de los que vienen abajo.
- Stock: "3 de cada uno" = stock 3; "S: 2, M: 4" = stock_por_variante.
Lo que no sea un producto (saludos, aclaraciones) no va.`;

function limpio(v: unknown, max: number): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : undefined;
}
function num(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Los argumentos de la IA, filtrados: un producto sin nombre no cuenta, los números tienen que ser números. */
export function productosValidos(a: Record<string, unknown>, desde = 0): ProductoLeido[] {
  const out: ProductoLeido[] = [];
  for (const x of Array.isArray(a.productos) ? (a.productos as Record<string, unknown>[]) : []) {
    const nombre = limpio(x?.nombre, 150);
    if (!nombre) continue;
    const opciones = (Array.isArray(x.variantes) ? (x.variantes as Record<string, unknown>[]) : [])
      .map((v) => ({ nombre: limpio(v?.nombre, 40) ?? '', valores: (Array.isArray(v?.valores) ? v.valores : []).map((s: unknown) => limpio(s, 60)).filter((s): s is string => !!s) }))
      .filter((o) => o.nombre && o.valores.length)
      .slice(0, 2);
    const stockPorVariante = (Array.isArray(x.stock_por_variante) ? (x.stock_por_variante as Record<string, unknown>[]) : [])
      .map((s) => ({ valores: (Array.isArray(s?.valores) ? s.valores : []).map((v: unknown) => limpio(v, 60)).filter((v): v is string => !!v), stock: Math.round(num(s?.stock) ?? -1) }))
      .filter((s) => s.valores.length && s.stock >= 0);
    const stock = num(x.stock);
    out.push({
      fila: desde + out.length + 1,
      nombre,
      categoria: limpio(x.categoria, 60),
      precio: num(x.precio) || undefined,
      costo: num(x.costo),
      ganancia: num(x.ganancia) || undefined,
      stock: stock != null ? Math.round(stock) : undefined,
      descripcion: limpio(x.descripcion, 2000),
      opciones,
      ...(stockPorVariante.length ? { stockPorVariante } : {}),
    });
  }
  return out;
}

/** Corta el texto en pedazos de hasta `PEDAZO` caracteres, siempre en un renglón (un producto no queda partido). */
export function pedazos(t: string, largo = PEDAZO): string[] {
  const out: string[] = [];
  let actual = '';
  for (const linea of t.split(/\r?\n/)) {
    if (actual && actual.length + linea.length + 1 > largo) {
      out.push(actual);
      actual = '';
    }
    actual = actual ? `${actual}\n${linea}` : linea;
  }
  if (actual.trim()) out.push(actual);
  return out;
}

export async function extraerProductos(p: { llm: Llm; modelo?: string; texto: string; categorias: string[] }): Promise<ResultadoDeIa<{ productos: ProductoLeido[]; categoriaParaTodos?: string; gananciaParaTodos?: number }>> {
  const usos: LlmUsage[] = [];
  const productos: ProductoLeido[] = [];
  let categoriaParaTodos: string | undefined;
  let gananciaParaTodos: number | undefined;
  // El título de sección del pedazo anterior sigue valiendo en el siguiente: se le pasa como contexto.
  let ultimaCategoria: string | undefined;
  const sistema = `${SISTEMA_PRODUCTOS}${p.categorias.length ? `\nCategorías que ya tiene la tienda: ${p.categorias.slice(0, 40).join(', ')}. Si un producto entra claramente en una, usala.` : ''}`;
  for (const pedazo of pedazos(p.texto)) {
    const contexto = ultimaCategoria ? `(Sigue la lista. Los productos sin título arriba son de la categoría "${ultimaCategoria}".)\n` : '';
    const r = await llamar(p.llm, p.modelo, sistema, `${contexto}${pedazo}`, HERRAMIENTA_PRODUCTOS);
    usos.push(...r.usos);
    if (!r.valor) continue;
    const nuevos = productosValidos(r.valor, productos.length);
    if (ultimaCategoria) for (const n of nuevos) n.categoria ??= ultimaCategoria;
    productos.push(...nuevos);
    ultimaCategoria = nuevos[nuevos.length - 1]?.categoria ?? ultimaCategoria;
    categoriaParaTodos ??= limpio(r.valor.categoria_para_todos, 60);
    const g = num(r.valor.ganancia_para_todos);
    if (gananciaParaTodos == null && g && g < 1000) gananciaParaTodos = g;
    if (productos.length >= MAX_PRODUCTOS_DE_TEXTO) break;
  }
  return { valor: productos.length ? { productos: productos.slice(0, MAX_PRODUCTOS_DE_TEXTO), categoriaParaTodos, gananciaParaTodos } : null, usos };
}

/** Lo que gastaron las llamadas de una lectura, como un turno más de Orbi en WhatsApp (cuenta para el cupo del paquete). */
export function metricasDeUsos(usos: LlmUsage[], herramienta: string): MetricasDelTurno {
  const progreso = nuevoProgresoDelTurno();
  for (const u of usos) {
    sumarConsumo(progreso.consumo, u);
    progreso.modeloReportado = u.model;
  }
  progreso.llamadasAlModelo = usos.length;
  progreso.toolsPedidas = usos.length ? [herramienta] : [];
  return metricas(progreso);
}
