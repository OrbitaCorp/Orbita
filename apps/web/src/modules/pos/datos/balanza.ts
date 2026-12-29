import { importeDe, leerMilesimas, milesimasDe, type Medida } from './medida'
import { aCentavos, leerImporte } from './plata'
import type { Producto } from './tipos'

// La etiqueta que imprime la balanza. La balanza está sola en el mostrador y la caja en otro lado: lo que las une es ese
// código. Es un EAN-13 de uso interno: "2" y otra cifra, el número del producto en la balanza, el peso o el importe, y la
// cifra de control. Cuántas cifras ocupa cada parte se elige en la balanza, así que acá se aprende leyendo una etiqueta
// (`aprender`) en vez de pedirle a nadie que sepa el formato.

export interface FormatoBalanza {
  /** Las dos primeras cifras: "20" a "29". Puede haber uno para cada una (peso y unidad, por ejemplo). */
  prefijo: string
  /** Cuántas cifras tiene el número del producto. */
  codigo: 4 | 5 | 6
  dato: 'peso' | 'importe'
  /** Cuántas de las últimas cifras del dato son decimales: 01250 con 3 es 1,250. */
  decimales: number
}
export interface Etiqueta { numero: string; dato: 'peso' | 'importe'; valor: number }

const limpio = (codigo: string) => codigo.replace(/\s+/g, '')
const conControlBien = (c: string): boolean => {
  const suma = [...c.slice(0, 12)].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0)
  return (10 - (suma % 10)) % 10 === Number(c[12])
}
/** ¿Puede ser de una balanza? Los códigos de los envases no empiezan con 2: esos números son para uso interno del local. */
export const pareceEtiqueta = (codigo: string): boolean => /^2\d{12}$/.test(limpio(codigo)) && conControlBien(limpio(codigo))

const partes = (c: string, cifras: number) => ({ numero: c.slice(2, 2 + cifras).replace(/^0+(?=\d)/, ''), dato: Number(c.slice(2 + cifras, 12)) })

export function leerEtiqueta(codigo: string, formatos: FormatoBalanza[]): Etiqueta | null {
  const c = limpio(codigo)
  const f = pareceEtiqueta(c) ? formatos.find(x => x.prefijo === c.slice(0, 2)) : undefined
  if (!f) return null
  const { numero, dato } = partes(c, f.codigo)
  return { numero, dato: f.dato, valor: dato / 10 ** f.decimales }
}

/**
 * Lo que se cobra por una etiqueta. Con el peso, manda el precio cargado acá; con el importe, manda el que imprimió la
 * balanza y los kilos salen de la cuenta. null: la etiqueta dice cero, o el producto no tiene precio.
 */
export function medirEtiqueta(e: Etiqueta, p: Pick<Producto, 'precio' | 'unidad'>): { medida: Medida; importe: number } | null {
  if (!p.unidad) return null
  const milesimas = e.dato === 'peso' ? Math.round(e.valor * 1000) : milesimasDe(e.valor, p.precio)
  if (!milesimas) return null
  const importe = e.dato === 'peso' ? importeDe(p.precio, milesimas) : e.valor
  return aCentavos(importe) > 0 ? { medida: { unidad: p.unidad, milesimas, precio: p.precio }, importe } : null
}

/**
 * El formato que explica una etiqueta, sabiendo lo que dice impreso: el número del producto y el peso o el importe.
 * null: ninguno da. No depende de conocer la marca de la balanza.
 */
export function aprender(codigo: string, impreso: { numero: string; peso: string; importe: string }): FormatoBalanza | null {
  const c = limpio(codigo)
  const numero = impreso.numero.trim().replace(/^0+(?=\d)/, '')
  if (!pareceEtiqueta(c) || !/^[1-9]\d{0,5}$/.test(numero)) return null
  const peso = leerMilesimas(impreso.peso)
  const importe = leerImporte(impreso.importe)
  for (const codigoCifras of [4, 5, 6] as const) {
    const p = partes(c, codigoCifras)
    if (p.numero !== numero || !p.dato) continue
    const base = { prefijo: c.slice(0, 2), codigo: codigoCifras }
    // Los gramos y los centavos, primero: es lo que traen casi todas.
    if (peso) for (const decimales of [3, 2, 4, 1, 0]) if (Math.round((p.dato * 1000) / 10 ** decimales) === peso) return { ...base, dato: 'peso', decimales }
    if (importe) for (const decimales of [0, 2, 1]) if (Math.round((p.dato * 100) / 10 ** decimales) === aCentavos(importe)) return { ...base, dato: 'importe', decimales }
  }
  return null
}
