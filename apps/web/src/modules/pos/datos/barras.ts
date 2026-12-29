// Códigos de barras para las etiquetas de precio, dibujados acá: anda sin internet y sin instalar nada.
// Los de 13 cifras (o 12, o 8) van como EAN, que es lo que ya trae el producto; cualquier otro, como Code 128.

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const R = L.map(x => [...x].map(b => (b === '1' ? '0' : '1')).join(''))
const G = R.map(x => [...x].reverse().join(''))
/** Cuáles de las seis primeras cifras van en G: así viaja la cifra que no se dibuja. */
const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

/** La última cifra de un EAN, que controla a las demás. */
export function controlEan(sinControl: string): number {
  const suma = [...sinControl].reverse().reduce((t, c, i) => t + Number(c) * (i % 2 ? 1 : 3), 0)
  return (10 - (suma % 10)) % 10
}
const esEan = (c: string) => /^\d+$/.test(c) && controlEan(c.slice(0, -1)) === Number(c.at(-1))

const C128 = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'
const patron = (n: number) => C128.slice(n * 6, n * 6 + 6)
/** Los anchos (barra, hueco, barra…) pasados a unos y ceros. */
const enBits = (anchos: string) => [...anchos].map((a, i) => (i % 2 ? '0' : '1').repeat(Number(a))).join('')

/** El código en unos (barra) y ceros (hueco). null si tiene algo que no se puede dibujar. */
export function barrasDe(codigo: string): string | null {
  const c = codigo.trim()
  const ean = c.length === 12 && esEan(c) ? `0${c}` : c
  if (ean.length === 13 && esEan(ean)) {
    const lados = PARIDAD[Number(ean[0])]
    const izq = [...ean.slice(1, 7)].map((d, i) => (lados[i] === 'L' ? L : G)[Number(d)]).join('')
    return `101${izq}01010${[...ean.slice(7)].map(d => R[Number(d)]).join('')}101`
  }
  if (c.length === 8 && esEan(c)) return `101${[...c.slice(0, 4)].map(d => L[Number(d)]).join('')}01010${[...c.slice(4)].map(d => R[Number(d)]).join('')}101`
  if (!/^[\x20-\x7e]{1,24}$/.test(c)) return null
  const valores = [...c].map(x => x.charCodeAt(0) - 32)
  const control = valores.reduce((t, v, i) => t + v * (i + 1), 104) % 103
  return `${[104, ...valores, control].map(v => enBits(patron(v))).join('')}1100011101011`
}

/** El dibujo, para poner adentro de una página. */
export function svgDeBarras(codigo: string): string | null {
  const bits = barrasDe(codigo)
  if (!bits) return null
  const barras = [...bits.matchAll(/1+/g)].map(m => `M${m.index} 0h${m[0].length}v10h-${m[0].length}z`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length} 10" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${barras}"/></svg>`
}
