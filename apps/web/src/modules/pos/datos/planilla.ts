import type { FilaProducto } from './api'
import type { Hoja } from './excel'
import type { Unidad } from './medida'
import type { Categoria, Producto } from './tipos'

// Los productos en una planilla. Sirve la que se baja de acá o la que traiga de otro sistema: las columnas se reconocen por
// su título, en cualquier orden. Quién es cada fila lo decide igual la API (apps/api/src/pos/dominio/importar.ts); acá se
// hace antes para mostrar qué va a pasar.

type Campo = 'nombre' | 'codigo' | 'precio' | 'costo' | 'categoria' | 'marca' | 'unidad' | 'stock' | 'stockMin'
const TITULOS: Record<Campo, { titulo: string; tambien: string[] }> = {
  nombre: { titulo: 'Nombre', tambien: ['producto', 'articulo', 'descripcion', 'detalle', 'nombre del producto'] },
  codigo: { titulo: 'Código', tambien: ['codigo de barras', 'codigo de barra', 'cod', 'cod barras', 'ean', 'sku', 'plu'] },
  precio: { titulo: 'Precio', tambien: ['precio de venta', 'precio venta', 'pvp', 'venta', 'precio final', 'importe'] },
  costo: { titulo: 'Costo', tambien: ['precio de costo', 'precio costo', 'precio de compra', 'compra'] },
  categoria: { titulo: 'Categoría', tambien: ['rubro', 'familia', 'seccion', 'departamento'] },
  marca: { titulo: 'Marca', tambien: ['fabricante'] },
  unidad: { titulo: 'Se vende por', tambien: ['unidad', 'unidad de medida', 'medida', 'um'] },
  stock: { titulo: 'Stock', tambien: ['cantidad', 'existencia', 'existencias', 'stock actual'] },
  stockMin: { titulo: 'Avisar cuando queden', tambien: ['stock minimo', 'minimo'] },
}
const CAMPOS = Object.keys(TITULOS) as Campo[]
export const MAX_FILAS = 10_000
/** De a cuántas se mandan. */
export const TANDA = 200

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
/** Un número como se escribe acá o como lo deja Excel: 15000, "15.000", "$ 15.000,50". null: no hay nada. NaN: no se entiende. */
function numero(v: unknown): number | null {
  if (typeof v === 'number') return v
  let s = v === null || v === undefined ? '' : String(v).replace(/[$\s]/g, '')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
}
const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim())
const deUnidad = (v: unknown): Unidad | null | undefined => {
  const t = plano(texto(v)).replace(/\./g, '')
  if (!t || ['unidad', 'unidades', 'u', 'un', 'uni'].includes(t)) return null
  return ['kg', 'kilo', 'kilos', 'k', 'kgs'].includes(t) ? 'KG' : ['m', 'metro', 'metros', 'mt', 'mts'].includes(t) ? 'M' : undefined
}

export interface FilaLeida { fila: number; datos: FilaProducto }
export interface Problema { fila: number; nombre: string; motivo: string }

/** En qué columna está cada cosa, por los títulos de una fila. */
function columnasDe(celdas: unknown[]): Map<Campo, number> {
  const donde = new Map<Campo, number>()
  celdas.forEach((c, i) => {
    const t = plano(texto(c)).replace(/[*.:]/g, '').trim()
    const campo = CAMPOS.find(k => plano(TITULOS[k].titulo) === t) ?? CAMPOS.find(k => TITULOS[k].tambien.includes(t))
    if (campo && !donde.has(campo)) donde.set(campo, i)
  })
  return donde
}

/** Trae un solo precio y no dice de cuál es: en la lista de un proveedor es lo que cuesta, no lo que se cobra. */
export const traeUnSoloPrecio = (filas: FilaLeida[]) => filas.some(f => f.datos.precio != null) && !filas.some(f => f.datos.costo != null)
export const comoCosto = (filas: FilaLeida[]): FilaLeida[] => filas.map(f => ({ ...f, datos: { ...f.datos, costo: f.datos.precio, precio: null } }))

/** Lo que se entendió de la planilla. Falla con un mensaje si no parece una de productos. */
export function leerPlanilla(filas: { fila: number; celdas: unknown[] }[]): { buenas: FilaLeida[]; problemas: Problema[] } {
  // Las listas de los proveedores suelen traer arriba su nombre y la fecha: los títulos pueden no estar en la primera fila.
  const cabezas = filas.slice(0, 15).map(f => columnasDe(f.celdas))
  const i = Math.max(0, cabezas.findIndex(c => c.has('nombre') && c.size > 1))
  const donde = cabezas[i] ?? new Map<Campo, number>()
  const resto = filas.slice(i + 1)
  if (!donde.has('nombre')) throw new Error('No encontramos la columna «Nombre». Arriba de cada columna tiene que estar su título: Nombre, Precio, Código…')
  if (!resto.length) throw new Error('Esa planilla no tiene productos.')
  if (resto.length > MAX_FILAS) throw new Error(`Esa planilla tiene ${resto.length.toLocaleString('es-AR')} productos. Se pueden cargar hasta ${MAX_FILAS.toLocaleString('es-AR')} por vez: partila en dos.`)
  const buenas: FilaLeida[] = []
  const problemas: Problema[] = []
  for (const { fila, celdas } of resto) {
    const v = (k: Campo) => (donde.has(k) ? celdas[donde.get(k)!] : undefined)
    const nombre = texto(v('nombre'))
    const mal: string[] = []
    const cifra = (k: Campo, decimales: number, max: number) => {
      const n = numero(v(k))
      if (n === null) return null
      if (Number.isNaN(n) || n < 0 || n > max) { mal.push(`«${texto(v(k))}» no sirve en ${TITULOS[k].titulo}`); return null }
      return Number(n.toFixed(decimales))
    }
    const unidad = deUnidad(v('unidad'))
    const datos: FilaProducto = {
      nombre: nombre.slice(0, 120), precio: cifra('precio', 2, 99_999_999), costo: cifra('costo', 2, 99_999_999), codigo: texto(v('codigo')).slice(0, 60) || null,
      categoria: texto(v('categoria')).slice(0, 60) || null, marca: texto(v('marca')).slice(0, 60) || null, unidad: unidad ?? null, stock: cifra('stock', 3, 999_999), stockMin: cifra('stockMin', 3, 999_999),
    }
    if (!nombre) mal.unshift('Le falta el nombre')
    if (unidad === undefined) mal.push(`«${texto(v('unidad'))}» no sirve en ${TITULOS.unidad.titulo}: poné Unidad, Kilo o Metro`)
    if (mal.length) problemas.push({ fila, nombre, motivo: `${mal.join('. ')}.` })
    else buenas.push({ fila, datos })
  }
  return { buenas, problemas }
}

const claveDeCodigo = (c: string) => { const limpio = c.replace(/\s+/g, ''); return /^\d{1,6}$/.test(limpio) ? limpio.replace(/^0+(?=\d)/, '') : limpio }
const claveDeNombre = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase()
const completo = (p: Producto) => [p.nombre, p.detalle].filter(Boolean).join(' ')

export interface Revision { nuevos: FilaLeida[]; /** `suyo`: el producto que ya está. */ cambian: (FilaLeida & { suyo: Producto })[]; problemas: Problema[] }
export function revisar(filas: FilaLeida[], productos: Producto[]): Revision {
  const porCodigo = new Map(productos.flatMap(p => (p.codigo ? [[claveDeCodigo(p.codigo), p] as const] : [])))
  const porNombre = new Map<string, Producto[]>()
  for (const p of productos) porNombre.set(claveDeNombre(completo(p)), [...(porNombre.get(claveDeNombre(completo(p))) ?? []), p])
  const conTalles = new Set(productos.filter(p => p.detalle).map(p => claveDeNombre(p.nombre)))
  const vistos = new Set<string>()
  const r: Revision = { nuevos: [], cambian: [], problemas: [] }
  for (const f of filas) {
    const codigo = f.datos.codigo ? claveDeCodigo(f.datos.codigo) : null
    const nombre = claveDeNombre(f.datos.nombre)
    const mal = (motivo: string) => { r.problemas.push({ fila: f.fila, nombre: f.datos.nombre, motivo }) }
    const clave = codigo ? `c:${codigo}` : `n:${nombre}`
    if (vistos.has(clave)) { mal(codigo ? 'Ese código está repetido en la planilla.' : 'Ese nombre está repetido en la planilla. Ponele un código a cada uno.'); continue }
    vistos.add(clave)
    const iguales = (porNombre.get(nombre) ?? []).filter(p => !codigo || !p.codigo)
    const suyo = (codigo ? porCodigo.get(codigo) : undefined) ?? (iguales.length === 1 ? iguales[0] : undefined)
    if (!suyo && iguales.length > 1) { mal('Hay más de un producto con ese nombre. Poné el código del que querés cambiar.'); continue }
    if (!suyo && !codigo && conTalles.has(nombre)) { mal('Ese producto tiene talles o colores. Poné el código, o el nombre con su talle.'); continue }
    const unidad = suyo ? suyo.unidad ?? null : f.datos.unidad ?? null
    if (!unidad && [f.datos.stock, f.datos.stockMin].some(n => n != null && !Number.isInteger(n))) { mal('El stock tiene que ser un número entero: se vende por unidad.'); continue }
    if (suyo) {
      if (vistos.has(`id:${suyo.id}`)) { mal('Ese producto está repetido en la planilla.'); continue }
      vistos.add(`id:${suyo.id}`)
      r.cambian.push({ ...f, suyo })
    } else if (f.datos.precio == null) mal('Es un producto nuevo y le falta el precio.')
    else r.nuevos.push(f)
  }
  return r
}

/** Los productos cargados, listos para cambiar y volver a subir. Sin ninguno, sale con dos de ejemplo. */
export function hojaDeProductos(productos: Producto[], categorias: Categoria[]): Hoja {
  const de = new Map(categorias.map(c => [c.id, c.nombre]))
  const nombreDe = { KG: 'Kilo', M: 'Metro' } as const
  return {
    nombre: 'Productos',
    columnas: CAMPOS.map(k => ({ titulo: TITULOS[k].titulo, ancho: k === 'nombre' ? 38 : k === 'stockMin' ? 21 : 17, es: k === 'precio' || k === 'costo' ? 'plata' : k === 'stock' || k === 'stockMin' ? 'cantidad' : 'texto',
      ...(k === 'unidad' && { nota: 'Unidad, Kilo o Metro. Vacío es por unidad.' }), ...(k === 'stock' && { nota: 'Cuánto hay. Vacío: queda como estaba.' }) })),
    filas: productos.length
      ? productos.map(p => [completo(p), p.codigo, p.precio, p.costo, de.get(p.categoriaId ?? '') ?? null, p.marca ?? null, p.unidad ? nombreDe[p.unidad] : 'Unidad', p.stock, p.stockMin || null])
      : [['Gaseosa cola 1,5 L', '7790000000012', 2500, 1800, 'Bebidas', 'Marca', 'Unidad', 24, 6], ['Queso cremoso', null, 9800, 6900, 'Fiambres', null, 'Kilo', 4.5, 1]],
  }
}
