import { afterEach, describe, expect, it, vi } from 'vitest'
import { TOPE_NOTAS, anotar, guardarBorrador, leerBorrador, paraEnviar, quitar, type Borrador } from '../notasPiloto'

const B: Borrador = { abierto: true, quien: 'Sol', texto: '', notas: [] }
const conMemoria = (inicial: Record<string, string> = {}) => {
  const m = { ...inicial }
  vi.stubGlobal('window', { localStorage: { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v } } })
}

describe('las notas de un piloto', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('cada nota queda con la pantalla donde se escribió, aunque después cambie', () => {
    const uno = anotar({ ...B, texto: '  El botón queda tapado ' }, 'Agenda')
    expect(uno).toMatchObject({ texto: '', notas: [{ pantalla: 'Agenda', texto: 'El botón queda tapado' }] })
    expect(anotar({ ...uno, texto: 'Muy claro' }, 'Equipo').notas.map(n => n.pantalla)).toEqual(['Agenda', 'Equipo'])
  })

  it('lo escrito sin anotar también se envía, y lo vacío no', () => {
    expect(paraEnviar({ ...B, texto: 'Falta algo' }, 'Pagos')).toEqual([{ pantalla: 'Pagos', texto: 'Falta algo' }])
    expect(paraEnviar({ ...B, texto: '  ' }, 'Pagos')).toEqual([])
  })

  it('con la lista llena no pierde lo que se está escribiendo', () => {
    const lleno = { ...B, texto: 'una más', notas: Array.from({ length: TOPE_NOTAS }, () => ({ pantalla: 'Agenda', texto: 'x' })) }
    expect(anotar(lleno, 'Agenda')).toBe(lleno)
  })

  it('se borra de a una y se recuerda por negocio', () => {
    conMemoria()
    const dos = { ...B, notas: [{ pantalla: 'Agenda', texto: 'a' }, { pantalla: 'Pagos', texto: 'b' }] }
    guardarBorrador('n1', quitar(dos, 0))
    expect(leerBorrador('n1', false)).toEqual({ ...B, notas: [{ pantalla: 'Pagos', texto: 'b' }] })
    expect(leerBorrador('n2', false)).toEqual({ abierto: false, quien: '', texto: '', notas: [] })
  })

  it('un guardado roto no rompe el panel', () => {
    conMemoria({ 'orbita:comentarios-piloto:n1': '{"notas":[1,{"texto":"x"}],"abierto":"si"}', 'orbita:comentarios-piloto:n2': '{' })
    expect(leerBorrador('n1', true)).toEqual({ abierto: true, quien: '', texto: '', notas: [] })
    expect(leerBorrador('n2', true).notas).toEqual([])
  })
})
