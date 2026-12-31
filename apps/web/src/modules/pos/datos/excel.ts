// Las planillas del punto de venta: leer una y armar otra. La librería pesa: se baja recién cuando hace falta.

const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const FORMATOS = { plata: '#,##0.00', cantidad: '#,##0.###', texto: '@', fecha: undefined } as const
export type Celda = string | number | null
export interface Hoja { nombre: string; columnas: { titulo: string; ancho?: number; es?: keyof typeof FORMATOS; nota?: string }[]; filas: Celda[][] }

export async function armarExcel(hojas: Hoja[]): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default
  const libro = new ExcelJS.Workbook()
  libro.creator = 'Órbita'
  for (const h of hojas) {
    const hoja = libro.addWorksheet(h.nombre, { views: [{ state: 'frozen', ySplit: 1 }] })
    h.columnas.forEach((c, i) => {
      const col = hoja.getColumn(i + 1)
      col.width = c.ancho ?? 16
      const formato = FORMATOS[c.es ?? 'fecha']
      if (formato) col.numFmt = formato
    })
    const cabeza = hoja.addRow(h.columnas.map(c => c.titulo))
    cabeza.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cabeza.height = 22
    cabeza.numFmt = 'General'
    h.columnas.forEach((c, i) => { if (c.nota) cabeza.getCell(i + 1).note = c.nota })
    // Títulos en azul con filtro, y una fila sí y otra no con fondo: se lee mejor y se puede ordenar sin tocar nada.
    h.columnas.forEach((c, i) => {
      const celda = cabeza.getCell(i + 1)
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }
      celda.alignment = { vertical: 'middle', horizontal: c.es === 'plata' || c.es === 'cantidad' ? 'right' : 'left' }
    })
    h.filas.forEach((f, n) => {
      const fila = hoja.addRow(f)
      if (n % 2) h.columnas.forEach((_, i) => { fila.getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5FB' } } })
    })
    if (h.filas.length) hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: h.columnas.length } }
  }
  return new Blob([await libro.xlsx.writeBuffer()], { type: TIPO })
}

export function bajar(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const valorDe = (v: unknown): unknown => {
  if (v === null || v === undefined || typeof v !== 'object') return v
  const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown }
  if (Array.isArray(o.richText)) return o.richText.map(t => t.text).join('')
  if ('result' in o) return valorDe(o.result)
  return 'text' in o ? valorDe(o.text) : null
}

/** Todas las filas con algo escrito, cada una con su número. Falla con un mensaje para mostrar. */
export async function leerFilas(archivo: Blob): Promise<{ fila: number; celdas: unknown[] }[]> {
  const ExcelJS = (await import('exceljs')).default
  const libro = new ExcelJS.Workbook()
  try { await libro.xlsx.load(await archivo.arrayBuffer()) } catch { throw new Error('No pudimos abrir ese archivo. Tiene que ser un Excel (.xlsx). Si es de otro tipo, abrilo y guardalo como «Libro de Excel».') }
  const filas: { fila: number; celdas: unknown[] }[] = []
  libro.worksheets[0]?.eachRow((f, fila) => {
    const celdas = Array.from({ length: f.cellCount }, (_, i) => valorDe(f.getCell(i + 1).value))
    if (celdas.some(c => c !== null && c !== undefined && String(c).trim() !== '')) filas.push({ fila, celdas })
  })
  return filas
}
