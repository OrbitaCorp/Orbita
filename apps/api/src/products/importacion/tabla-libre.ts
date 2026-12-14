// La carga masiva por WhatsApp más allá de la plantilla (pedido del usuario, 14/12/2026): un Excel o un .csv con OTRAS columnas
// ("Producto", "P. venta", "Cant.", "Talle"…), una lista escrita en el bloc de notas o un texto largo con todos los productos.
//
// Acá está lo que NO es IA: leer la tabla tal cual (todas las celdas como texto), pasar a productos lo que la IA dijo que es cada
// columna (o lo que la IA sacó de un texto libre), calcular el precio con la ganancia, agrupar las filas que son variantes de un
// mismo producto y armar las filas de la plantilla. De ahí en adelante sigue la MISMA validación de siempre (armarProductos), así
// que lo que entra por acá no puede saltearse ninguna regla del alta de productos.
//
// Y el Excel de la plantilla (vacío, para el que la pide, o con sus productos ya acomodados): la misma que baja el panel en
// Productos → Importar (apps/web/.../importar/excelProductos.ts, armarPlantilla). Si cambian las columnas, cambian las dos.
import ExcelJS from 'exceljs'
import {
    COLUMNAS, MARCA_EJEMPLO, MAX_FILAS, ArchivoInvalido, numero, plano, valores,
    type ClaveColumna, type FilaCruda, type Lectura, type UpsertProductInput,
} from './excel-productos'

/** Filas × celdas, todo como texto. La fila 0 es la primera del archivo. */
export type Tabla = string[][]

/** Lo que puede ser una columna de una planilla cualquiera. */
export const CAMPOS_DE_COLUMNA = [
    'nombre', 'categoria', 'precio', 'costo', 'ganancia', 'stock', 'descripcion',
    'variante1', 'valores1', 'variante2', 'valores2', 'estado',
    // Una fila por variante ("Remera | M | 3"): el valor de ESA fila. Las filas con el mismo nombre se juntan en un producto.
    'valor_variante1', 'valor_variante2',
    'ignorar',
] as const
export type CampoDeColumna = typeof CAMPOS_DE_COLUMNA[number]

export interface Mapeo {
    /** Fila de los títulos, desde 1. 0 = no hay títulos: los datos empiezan en la primera. */
    filaDeTitulos: number
    columnas: { columna: number; campo: CampoDeColumna }[]
    /** Para las columnas valor_variante1/2: cómo se llama esa variante ("Talle", "Color"). */
    nombreVariante1?: string
    nombreVariante2?: string
    /** Lo que el dueño dijo para todos ("todos van en Ropa", "ponele 40% de ganancia a todo"). */
    categoriaParaTodos?: string
    gananciaParaTodos?: number
}

/** Un producto leído de una planilla libre o de un texto, antes de pasar por la validación de la plantilla. */
export interface ProductoLeido {
    /** Para ubicarlo en los avisos: la fila del archivo o el orden en el texto. */
    fila: number
    nombre: string
    categoria?: string
    precio?: number
    costo?: number
    /** Porcentaje de ganancia sobre el costo: con el costo y sin precio, el precio sale de acá. */
    ganancia?: number
    stock?: number
    descripcion?: string
    estado?: string
    opciones: { nombre: string; valores: string[] }[]
    /** Stock de cada combinación, cuando no es el mismo para todas ("S: 3, M: 5"). */
    stockPorVariante?: { valores: string[]; stock: number }[]
}

/** Lo que sale de pasar productos leídos a filas de la plantilla. */
export interface FilasArmadas {
    filas: FilaCruda[]
    /** fila → stock de cada combinación (se aplica después de armarProductos). */
    stockPorVariante: Map<number, { valores: string[]; stock: number }[]>
    /** Lo que se completó solo y conviene decirle ("3 productos sin categoría van a General"). */
    avisos: string[]
}

export const CATEGORIA_POR_DEFECTO = 'General'
/** El precio que sale de la ganancia se redondea a la centena: $14.137 no lo pone nadie. */
export const REDONDEO_DE_GANANCIA = 100

const texto = (v: unknown) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim())

/** Lo que devuelve una celda de ExcelJS puede ser texto enriquecido, una fórmula o un link. */
function valorCelda(v: unknown): string {
    if (v == null) return ''
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    if (typeof v !== 'object') return texto(v)
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown }
    if (Array.isArray(o.richText)) return texto(o.richText.map(t => t.text).join(''))
    if ('result' in o) return valorCelda(o.result)
    if ('text' in o) return valorCelda(o.text)
    return ''
}

/** Todas las celdas de la hoja con más datos (o la que se llama "Productos"), como texto. Sin filas vacías al final. */
export async function tablaDeExcel(archivo: Buffer): Promise<Tabla> {
    const wb = new ExcelJS.Workbook()
    try { await wb.xlsx.load(archivo as unknown as ArrayBuffer) }
    catch { throw new ArchivoInvalido('No pude abrir el archivo. Tiene que ser un Excel (.xlsx) o un .csv: si lo tenés en otro formato, abrilo y usá "Guardar como → Libro de Excel".') }
    const hojas = wb.worksheets.filter(h => h.state !== 'hidden' && h.rowCount > 0)
    const hoja = hojas.find(h => plano(h.name) === 'productos') ?? hojas.sort((a, b) => b.actualRowCount - a.actualRowCount)[0]
    if (!hoja) throw new ArchivoInvalido('El archivo no tiene ninguna hoja con datos.')
    const tabla: Tabla = []
    hoja.eachRow({ includeEmpty: true }, (fila, n) => {
        if (n > MAX_FILAS + 20) return
        const celdas: string[] = []
        fila.eachCell({ includeEmpty: true }, (celda, col) => { celdas[col - 1] = valorCelda(celda.value) })
        tabla[n - 1] = Array.from(celdas, c => c ?? '')
    })
    return limpiarTabla(Array.from(tabla, f => f ?? []))
}

/** Lo pegado de una planilla o un .csv: columnas por tabulación, punto y coma o coma. */
export function tablaDeTexto(t: string): Tabla {
    const lineas = t.replace(/^﻿/, '').split(/\r?\n/)
    const con = (s: string) => lineas.reduce((n, l) => n + (l.includes(s) ? 1 : 0), 0)
    const sep = con('\t') >= 2 ? '\t' : con(';') >= 2 ? ';' : ','
    return limpiarTabla(lineas.map(l => celdas(l, sep)))
}

function celdas(linea: string, sep: string): string[] {
    const out: string[] = []
    let actual = ''
    let entreComillas = false
    for (let i = 0; i < linea.length; i++) {
        const c = linea[i]
        if (c === '"') {
            if (entreComillas && linea[i + 1] === '"') { actual += '"'; i++ }
            else entreComillas = !entreComillas
        } else if (c === sep && !entreComillas) { out.push(actual); actual = '' }
        else actual += c
    }
    out.push(actual)
    return out.map(texto)
}

function limpiarTabla(t: Tabla): Tabla {
    const filas = t.map(f => f.map(texto))
    while (filas.length && filas[filas.length - 1].every(c => !c)) filas.pop()
    return filas
}

/** Las primeras filas, como se las muestra a la IA para que diga qué es cada columna (A = 1, B = 2…). */
export function muestraDeTabla(t: Tabla, filas = 8): string {
    const letra = (n: number) => (n < 26 ? String.fromCharCode(65 + n) : `${String.fromCharCode(64 + Math.floor(n / 26))}${String.fromCharCode(65 + (n % 26))}`)
    return t.slice(0, filas)
        .map((f, i) => `Fila ${i + 1}: ${f.map((c, j) => (c ? `${letra(j)}(${j + 1})=${c.slice(0, 60)}` : '')).filter(Boolean).join(' | ')}`)
        .join('\n')
}

/** ¿La primera fila son los títulos de la plantilla? Entonces la lee la importación de siempre, sin IA. */
export function esDeLaPlantilla(t: Tabla): boolean {
    const titulos = new Set(COLUMNAS.map(c => plano(c.titulo)))
    const primera = (t[0] ?? []).map(c => plano(c.replace(/\*/g, '')))
    return COLUMNAS.filter(c => c.obligatoria).every(c => primera.includes(plano(c.titulo))) && primera.filter(c => titulos.has(c)).length >= 3
}

/**
 * Pasa una tabla a productos con lo que la IA dijo de cada columna. Si hay columnas "valor_variante" (una fila por talle o por
 * color), las filas con el mismo nombre (y la misma categoría) se juntan en un producto, con el stock de cada combinación.
 */
export function productosDesdeTabla(t: Tabla, m: Mapeo): ProductoLeido[] {
    const de = (campo: CampoDeColumna) => m.columnas.find(c => c.campo === campo)?.columna
    const celda = (f: string[], campo: CampoDeColumna) => {
        const col = de(campo)
        return col ? texto(f[col - 1]) : ''
    }
    const num = (s: string) => {
        const n = numero(s.replace(/[^\d.,$\s-]/g, '') || null)
        return n == null || Number.isNaN(n) ? undefined : n
    }
    const porVariante = !!de('valor_variante1')
    const leidos: ProductoLeido[] = []
    const porClave = new Map<string, ProductoLeido>()
    t.forEach((f, i) => {
        if (i < m.filaDeTitulos) return
        const nombre = celda(f, 'nombre')
        if (!nombre || plano(nombre).startsWith(plano(MARCA_EJEMPLO))) return
        const categoria = celda(f, 'categoria') || undefined
        const stock = num(celda(f, 'stock'))
        const base: ProductoLeido = {
            fila: i + 1, nombre, categoria,
            precio: num(celda(f, 'precio')), costo: num(celda(f, 'costo')), ganancia: num(celda(f, 'ganancia').replace('%', '')),
            descripcion: celda(f, 'descripcion') || undefined, estado: celda(f, 'estado') || undefined,
            opciones: [], ...(porVariante ? {} : { stock }),
        }
        for (const [op, vs] of [['variante1', 'valores1'], ['variante2', 'valores2']] as const) {
            const nombreOp = celda(f, op)
            const vals = valores(celda(f, vs))
            if (nombreOp && vals.length) base.opciones.push({ nombre: nombreOp, valores: vals })
        }
        if (!porVariante) { leidos.push(base); return }

        // Una fila por variante: se junta con las otras filas del mismo producto.
        const v1 = celda(f, 'valor_variante1')
        const v2 = celda(f, 'valor_variante2')
        const clave = `${plano(categoria ?? '')}|${plano(nombre)}`
        let p = porClave.get(clave)
        if (!p) {
            p = { ...base, opciones: [], stockPorVariante: [] }
            porClave.set(clave, p)
            leidos.push(p)
        }
        p.precio ??= base.precio
        p.costo ??= base.costo
        p.descripcion ??= base.descripcion
        const sumar = (pos: number, nombreOp: string, valor: string) => {
            if (!valor) return
            const o = p!.opciones[pos] ?? (p!.opciones[pos] = { nombre: nombreOp, valores: [] })
            if (!o.valores.some(x => plano(x) === plano(valor))) o.valores.push(valor)
        }
        sumar(0, m.nombreVariante1 || 'Variante', v1)
        if (v2) sumar(1, m.nombreVariante2 || 'Variante 2', v2)
        if (v1 && stock != null) p.stockPorVariante!.push({ valores: [v1, ...(v2 ? [v2] : [])], stock })
    })
    return leidos
}

/** El precio que sale del costo y la ganancia, redondeado a la centena. */
export function precioConGanancia(costo: number, ganancia: number): number {
    return Math.max(REDONDEO_DE_GANANCIA, Math.round((costo * (1 + ganancia / 100)) / REDONDEO_DE_GANANCIA) * REDONDEO_DE_GANANCIA)
}

/** Productos leídos → filas de la plantilla, con lo que se completó solo anotado para decírselo al dueño. */
export function filasDesdeLeidos(leidos: ProductoLeido[], o: { categoriaParaTodos?: string; gananciaParaTodos?: number } = {}): FilasArmadas {
    const filas: FilaCruda[] = []
    const stockPorVariante = new Map<number, { valores: string[]; stock: number }[]>()
    let sinCategoria = 0
    let conGanancia = 0
    leidos.forEach((p, i) => {
        const fila = i + 1
        const categoria = texto(p.categoria) || texto(o.categoriaParaTodos)
        if (!categoria) sinCategoria++
        const ganancia = p.ganancia ?? o.gananciaParaTodos
        let precio = p.precio
        if ((precio == null || precio <= 0) && p.costo != null && p.costo > 0 && ganancia != null && ganancia > 0) {
            precio = precioConGanancia(p.costo, ganancia)
            conGanancia++
        }
        const [op1, op2] = p.opciones.filter(x => x.nombre && x.valores.length).slice(0, 2)
        const porVariante = (p.stockPorVariante ?? []).filter(s => Number.isInteger(s.stock) && s.stock >= 0)
        // Si todas las combinaciones tienen el mismo stock, va en la columna Stock como en la plantilla.
        const combinaciones = (op1?.valores.length ?? 1) * (op2?.valores.length ?? 1)
        const mismo = porVariante.length === combinaciones && porVariante.length > 0 && porVariante.every(s => s.stock === porVariante[0].stock)
        const stock = p.stock ?? (mismo ? porVariante[0].stock : undefined)
        if (porVariante.length && !mismo) stockPorVariante.set(fila, porVariante)
        filas.push({
            fila,
            nombre: p.nombre,
            categoria: categoria || CATEGORIA_POR_DEFECTO,
            ...(precio != null ? { precio } : {}),
            ...(p.costo != null ? { costo: p.costo } : {}),
            ...(stock != null ? { stock } : {}),
            ...(p.descripcion ? { descripcion: p.descripcion } : {}),
            ...(op1 ? { variante1: op1.nombre, valores1: op1.valores.join(', ') } : {}),
            ...(op2 ? { variante2: op2.nombre, valores2: op2.valores.join(', ') } : {}),
            ...(p.estado ? { estado: p.estado } : {}),
        })
    })
    const avisos: string[] = []
    if (sinCategoria) avisos.push(`${sinCategoria === 1 ? 'Uno no tenía categoría: va' : `${sinCategoria} no tenían categoría: van`} a *${CATEGORIA_POR_DEFECTO}* (decime en cuál van y lo cambio).`)
    if (conGanancia) avisos.push(`A ${conGanancia === 1 ? 'uno le calculé el precio' : `${conGanancia} les calculé el precio`} con la ganancia sobre el costo, redondeado a la centena.`)
    return { filas, stockPorVariante, avisos }
}

/** El stock propio de cada combinación, sobre los productos ya validados. */
export function aplicarStockPorVariante(lectura: Lectura, porFila: Map<number, { valores: string[]; stock: number }[]>): void {
    for (const p of lectura.productos) {
        const lista = porFila.get(p.fila)
        if (!lista) continue
        const clave = (vs: string[]) => vs.map(plano).join('|')
        const stock = new Map(lista.map(s => [clave(s.valores), s.stock]))
        let total = 0
        for (const v of p.input.variants) {
            const s = stock.get(clave(v.optionValues)) ?? 0
            if (v.initialStock !== undefined || v.showStock !== false) v.initialStock = s
            total += s
        }
        p.stockTotal = total
    }
}

/** Los productos ya armados (los de una importación pendiente), de vuelta a filas de la plantilla, para "Ver en Excel". */
export function filasDePendiente(productos: { nombre: string; categoria: string; input: Omit<UpsertProductInput, 'categoryId'> }[]): { fila: FilaCruda; nota?: string }[] {
    return productos.map((p, i) => {
        const { input } = p
        const [op1, op2] = input.options ?? []
        const stocks = input.variants.map(v => v.initialStock)
        const todosIguales = stocks.every(s => s === stocks[0])
        const nota = todosIguales ? undefined : `Stock por variante: ${input.variants.map(v => `${v.optionValues.join(' / ')}: ${v.initialStock ?? 0}`).join(', ')}`
        return {
            fila: {
                fila: i + 1,
                nombre: p.nombre,
                categoria: p.categoria,
                precio: input.basePrice,
                ...(input.cost != null ? { costo: input.cost } : {}),
                ...(todosIguales && stocks[0] != null ? { stock: stocks[0] } : {}),
                ...(input.description ? { descripcion: input.description } : {}),
                ...(op1 ? { variante1: op1.name, valores1: op1.values.join(', ') } : {}),
                ...(op2 ? { variante2: op2.name, valores2: op2.values.join(', ') } : {}),
                estado: input.status === 'PUBLISHED' ? 'Publicado' : 'Borrador',
            },
            ...(nota ? { nota } : {}),
        }
    })
}

// ─── El Excel de la plantilla ────────────────────────────────────────────────

const EJEMPLO: (string | number)[][] = [
    [`${MARCA_EJEMPLO} Remera lisa`, 'Ropa', 15000, 7000, 5, 'Remera de algodón peinado, corte clásico.', 'Color', 'Rojo, Azul, Negro', 'Talle', 'S, M, L, XL', 'Borrador'],
    [`${MARCA_EJEMPLO} Licuadora 600 W`, 'Electrodomésticos', 89000, 52000, 6, 'Vaso de vidrio de 1,5 litros y 3 velocidades.', '', '', '', '', 'Publicado'],
    [`${MARCA_EJEMPLO} Bloques para armar`, 'Juguetes', 12500, 6000, 15, 'Bloques de encastre de colores, a partir de 4 años.', '', '', '', '', 'Borrador'],
    [`${MARCA_EJEMPLO} Auriculares bluetooth`, 'Electrónica', 38000, 21000, 10, 'Inalámbricos, con estuche de carga y 20 horas de batería.', 'Color', 'Negro, Blanco', '', '', 'Borrador'],
]
const AZUL = 'FF2563EB'
const AZUL_SUAVE = 'FFEFF6FF'

/**
 * El .xlsx de la plantilla, con las categorías de la tienda como lista desplegable. Sin `filas`, con las filas de ejemplo (para
 * el que la pide). Con `filas`, sus productos ya acomodados, listos para revisar o volver a mandar.
 */
export async function armarPlantilla(categorias: string[], filas?: { fila: FilaCruda; nota?: string }[]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook()
    wb.creator = 'Órbita'
    const hoja = wb.addWorksheet('Productos', { views: [{ state: 'frozen', ySplit: 1 }] })
    hoja.columns = COLUMNAS.map(c => ({ header: c.obligatoria ? `${c.titulo} *` : c.titulo, key: c.clave, width: c.ancho }))
    const cab = hoja.getRow(1)
    cab.height = 26
    cab.eachCell((celda, n) => {
        const col = COLUMNAS[n - 1]
        celda.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.obligatoria ? AZUL : 'FF475569' } }
        celda.alignment = { vertical: 'middle', horizontal: 'left' }
        celda.note = col.ayuda
    })

    const listas = wb.addWorksheet('Listas', { state: 'hidden' })
    listas.getColumn(1).values = ['Categorías', ...categorias]
    listas.getColumn(2).values = ['Estado', 'Borrador', 'Publicado']
    const iCat = COLUMNAS.findIndex(c => c.clave === 'categoria') + 1
    const iEstado = COLUMNAS.findIndex(c => c.clave === 'estado') + 1
    const validaciones = (hoja as unknown as { dataValidations: { add: (rango: string, v: object) => void } }).dataValidations
    const rango = (col: number) => { const letra = hoja.getColumn(col).letter; return `${letra}2:${letra}${MAX_FILAS + 1}` }
    if (categorias.length) {
        validaciones.add(rango(iCat), {
            type: 'list', allowBlank: true, formulae: [`Listas!$A$2:$A$${categorias.length + 1}`],
            showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Categoría nueva',
            error: 'Esa categoría todavía no existe en tu tienda. Si seguís, se va a crear al importar.',
        })
    }
    validaciones.add(rango(iEstado), {
        type: 'list', allowBlank: true, formulae: ['Listas!$B$2:$B$3'],
        showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Estado', error: 'Elegí Publicado o Borrador.',
    })
    for (const clave of ['precio', 'costo'] as const) hoja.getColumn(clave).numFmt = '#,##0.00'

    if (filas) {
        for (const { fila, nota } of filas) {
            const r = hoja.addRow(COLUMNAS.map(c => {
                const v = fila[c.clave as ClaveColumna]
                return v == null ? '' : (v as string | number)
            }))
            if (nota) r.getCell(COLUMNAS.findIndex(c => c.clave === 'stock') + 1).note = nota
        }
    } else {
        EJEMPLO.forEach(f => {
            const fila = hoja.addRow(f)
            fila.eachCell({ includeEmpty: true }, celda => {
                celda.font = { italic: true, color: { argb: 'FF64748B' } }
                celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL_SUAVE } }
            })
        })
        hoja.getCell(2, 1).note = 'Estas filas son de ejemplo, una de cada rubro. La remera tiene dos variantes (3 colores y 4 talles): con una sola fila se crean sus 12 combinaciones. No se importan: escribí tus productos debajo, o borralas y arrancá desde acá.'
    }

    const ayuda = wb.addWorksheet('Cómo completar')
    ayuda.getColumn(1).width = 22
    ayuda.getColumn(2).width = 100
    const linea = (a: string, b = '') => {
        const r = ayuda.addRow([a, b])
        r.getCell(1).font = { bold: true }
        r.getCell(2).alignment = { wrapText: true, vertical: 'top' }
        return r
    }
    linea('Cómo completar la plantilla').font = { bold: true, size: 14 }
    linea('')
    linea('1.', 'Una fila por producto, en la hoja "Productos". Las filas grises de ejemplo no se importan. No cambies los títulos de la primera fila.')
    linea('2.', 'Si el producto tiene variantes, no lo repitas: escribí la variante (Color) y sus valores separados por coma (Rojo, Azul, Negro). Con una segunda variante (Talle: S, M, L) se arman solas todas las combinaciones.')
    linea('3.', 'Todas las variantes arrancan con el precio y el stock de la fila. Si cada una tiene otro stock, decíselo a Orbi por WhatsApp después de importar.')
    linea('4.', 'El SKU no se completa: se genera solo. Las fotos no van en el Excel: después de importar, Orbi te las pide producto por producto.')
    linea('5.', 'Guardalo como Excel (.xlsx) y mandáselo a Orbi por WhatsApp, o subilo en Productos → Importar Excel del panel.')
    linea('')
    linea('Columnas').font = { bold: true }
    COLUMNAS.forEach(c => linea(c.obligatoria ? `${c.titulo} *` : c.titulo, c.ayuda))

    return Buffer.from(await wb.xlsx.writeBuffer())
}
