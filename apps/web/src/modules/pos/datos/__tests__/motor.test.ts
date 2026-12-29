import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PosApiError } from '../api'
import { aplicar } from '../aplicar'
import { enMemoria, type Local } from '../local'
import { Motor, conProblema, nuevoId, pendientes } from '../motor'
import type { Base, Operacion, OperacionNueva, Quien, Resultado } from '../tipos'
import { base } from './base'

const quien: Quien = { miembroId: 'm-1', nombre: 'Ana', rol: 'owner', negocioId: 'n-1', negocio: 'Kiosco', subrubros: ['kiosco'] }
const venta = (cambio: Partial<OperacionNueva> = {}): OperacionNueva => ({
  tipo: 'venta', id: nuevoId(), cajaId: null, clienteId: null, renglones: [{ varianteId: 'gaseosa', nombre: 'Gaseosa', detalle: null, cantidad: 2, precio: 1500 }],
  descuento: 0, pagos: [{ metodo: 'CASH', monto: 3000 }], fiado: 0, recibido: 5000, ...cambio,
} as OperacionNueva)

/** Una API de mentira que guarda de verdad: el mismo id dos veces cuenta una sola. */
function servidor() {
  const s = {
    base: base() as Base, hechas: new Map<string, Operacion>(), internet: true, llamadas: 0,
    responder: null as null | ((op: Operacion) => Partial<Resultado> | null),
    /** La API guarda, pero la respuesta se pierde en el camino. */
    pierdeRespuesta: false, sesion: true,
    api: {
      arranque: async () => { s.conectar(); return structuredClone(s.base) },
      sincronizar: async (ops: Operacion[]) => {
        s.conectar()
        s.llamadas++
        const resultados: Resultado[] = []
        for (const op of ops) {
          const otra = s.responder?.(op)
          if (otra) { resultados.push({ id: op.id, estado: 'ok', ...otra }); if (otra.estado === 'reintentar') break; if (otra.estado) continue }
          if (!s.hechas.has(op.id)) { s.hechas.set(op.id, op); s.base = aplicar(s.base, op, 'Ana') }
          if (!otra) resultados.push({ id: op.id, estado: 'ok', numero: op.tipo === 'venta' ? 100 + s.hechas.size : undefined })
        }
        if (s.pierdeRespuesta) { s.pierdeRespuesta = false; throw new PosApiError(0, 'corte') }
        return { resultados }
      },
    },
    conectar() { if (!s.internet) throw new PosApiError(0, 'sin internet'); if (!s.sesion) throw new PosApiError(401, 'Entrá de nuevo') },
  }
  return s
}
const gaseosas = (b: Base | null) => b?.productos.find(p => p.id === 'gaseosa')?.stock

describe('la caja con y sin internet', () => {
  let s: ReturnType<typeof servidor>
  let local: Local
  let motor: Motor
  const abrir = async () => { motor = new Motor(local, s.api, quien); await motor.arrancar(); await quieto() }
  const quieto = () => vi.advanceTimersByTimeAsync(0)
  beforeEach(() => { vi.useFakeTimers(); s = servidor(); local = enMemoria() })
  afterEach(() => { motor?.apagar(); vi.useRealTimers() })

  it('con internet, la venta llega y le ponen número', async () => {
    await abrir()
    const op = await motor.hacer(venta())
    await quieto()
    expect(s.hechas.size).toBe(1)
    expect(motor.leer()).toMatchObject({ cola: [], conexion: 'conectada', numeros: { [op.id]: 101 } })
    expect(gaseosas(motor.leer().base)).toBe(8)
    expect(op).toMatchObject({ miembroId: 'm-1', sinConexion: false })
  })

  it('con varias cajas, cada dispositivo pide y manda lo de la suya, y no cambia con algo sin mandar', async () => {
    const pedidos: string[] = []
    const arranque = s.api.arranque
    Object.assign(s.api, { arranque: async (puesto = '') => { pedidos.push(puesto); return arranque() } })
    s.base = { ...s.base, config: { ...s.base.config, puestos: ['Caja 2'] } }
    await abrir()
    expect(await motor.cambiarPuesto('Caja 2')).toBe(true)
    expect(pedidos.at(-1)).toBe('Caja 2')
    expect(await motor.hacer(venta())).toMatchObject({ puesto: 'Caja 2' })
    await quieto()
    s.internet = false
    await motor.hacer(venta())
    await quieto()
    expect(await motor.cambiarPuesto('')).toBe(false)
    expect(motor.leer().puesto).toBe('Caja 2')
  })

  it('sin internet se sigue vendiendo: baja el stock, entra la plata y queda en la cola', async () => {
    await abrir()
    s.internet = false
    await motor.hacer({ tipo: 'abrir_caja', id: 'caja-1', montoInicial: 10000 })
    await quieto()
    await motor.hacer(venta({ cajaId: 'caja-1' } as Partial<OperacionNueva>))
    await quieto()
    const e = motor.leer()
    expect(e.conexion).toBe('sin_internet')
    expect(pendientes(e.cola)).toHaveLength(2)
    expect(gaseosas(e.base)).toBe(8)
    expect(e.base?.caja).toMatchObject({ esperado: 13000, efectivoVentas: 3000, ventas: { cantidad: 1, total: 3000 } })
    expect(e.cola[1].op.sinConexion).toBe(true)
  })

  it('al volver internet manda todo solo, en orden, y nada queda contado dos veces', async () => {
    await abrir()
    s.internet = false
    await motor.hacer({ tipo: 'abrir_caja', id: 'caja-1', montoInicial: 0 })
    for (let i = 0; i < 3; i++) await motor.hacer(venta({ cajaId: 'caja-1' } as Partial<OperacionNueva>))
    await quieto()
    s.internet = true
    await vi.advanceTimersByTimeAsync(60_000)
    expect([...s.hechas.values()].map(o => o.tipo)).toEqual(['abrir_caja', 'venta', 'venta', 'venta'])
    const e = motor.leer()
    expect(e.cola).toEqual([])
    expect(gaseosas(e.base)).toBe(4)
    expect(e.base?.caja?.esperado).toBe(9000)
    expect(e.base).toEqual(s.base)
  })

  it('si se corta la respuesta la vuelve a mandar y la API la cuenta una sola vez', async () => {
    await abrir()
    s.pierdeRespuesta = true
    await motor.hacer(venta())
    await quieto()
    expect(pendientes(motor.leer().cola)).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(s.hechas.size).toBe(1)
    expect(motor.leer().cola).toEqual([])
    expect(gaseosas(motor.leer().base)).toBe(8)
  })

  it('cerrar el navegador sin internet no pierde ventas: al abrir siguen ahí y salen solas', async () => {
    await abrir()
    s.internet = false
    await motor.hacer(venta())
    await motor.hacer(venta())
    motor.apagar()
    await abrir()
    expect(pendientes(motor.leer().cola)).toHaveLength(2)
    expect(gaseosas(motor.leer().base)).toBe(6)
    s.internet = true
    motor.probarAhora()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(s.hechas.size).toBe(2)
    expect(gaseosas(motor.leer().base)).toBe(6)
  })

  it('una que la API no acepta no traba a las demás y queda a la vista con el motivo', async () => {
    await abrir()
    s.internet = false
    const mala = await motor.hacer(venta())
    const buena = await motor.hacer(venta())
    s.responder = op => (op.id === mala.id ? { estado: 'rechazada', motivo: 'No encontramos a ese cliente.' } : null)
    s.internet = true
    await vi.advanceTimersByTimeAsync(60_000)
    expect([...s.hechas.keys()]).toEqual([buena.id])
    expect(conProblema(motor.leer().cola).map(x => x.problema)).toEqual(['No encontramos a ese cliente.'])
    expect(gaseosas(motor.leer().base)).toBe(8)
    s.responder = null
    await motor.reintentar(conProblema(motor.leer().cola)[0].seq)
    await quieto()
    expect(s.hechas.size).toBe(2)
    expect(motor.leer().cola).toEqual([])
  })

  it('una que falla siempre se aparta después de varios intentos y deja pasar a las que siguen', async () => {
    await abrir()
    const terca = venta()
    s.responder = op => (op.id === terca.id ? { estado: 'reintentar', motivo: 'No se pudo guardar.' } : null)
    await motor.hacer(terca)
    await motor.hacer(venta())
    await vi.advanceTimersByTimeAsync(20_000)
    expect(pendientes(motor.leer().cola)).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(400_000)
    expect(conProblema(motor.leer().cola).map(x => x.op.id)).toEqual([terca.id])
    expect(pendientes(motor.leer().cola)).toEqual([])
    expect(s.hechas.size).toBe(1)
  })

  it('si la sesión venció se sigue vendiendo y pide entrar de nuevo, sin perder nada', async () => {
    await abrir()
    s.sesion = false
    await motor.hacer(venta())
    await quieto()
    expect(motor.leer().conexion).toBe('sin_sesion')
    expect(pendientes(motor.leer().cola)).toHaveLength(1)
    s.sesion = true
    motor.probarAhora()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(s.hechas.size).toBe(1)
  })

  it('cuando la API la acomodó distinto (otra caja abierta) trae cómo quedó', async () => {
    await abrir()
    s.responder = op => (op.tipo === 'abrir_caja' ? { estado: 'ok', cajaId: 'la-otra', avisos: ['caja_ya_abierta'] } : null)
    s.base = aplicar(s.base, { tipo: 'abrir_caja', id: 'la-otra', montoInicial: 7000, fecha: '2026-12-28T10:00:00.000Z', miembroId: null, sinConexion: false })
    await motor.hacer({ tipo: 'abrir_caja', id: 'la-mia', montoInicial: 100 })
    await vi.advanceTimersByTimeAsync(10)
    expect(motor.leer().base?.caja).toMatchObject({ id: 'la-otra', montoInicial: 7000 })
  })

  it('las ventas de otro negocio que quedaron en este navegador no se mezclan', async () => {
    const op = { ...venta(), fecha: '2026-12-28T10:00:00.000Z', miembroId: null, sinConexion: true } as Operacion
    await local.encolar('otro-negocio', op)
    await abrir()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(motor.leer().cola).toEqual([])
    expect(s.hechas.size).toBe(0)
    expect((await local.leer()).cola).toHaveLength(1)
  })

  it('vender mientras se está trayendo lo último no pierde esa venta de la pantalla', async () => {
    await abrir()
    let soltar = () => {}
    const original = s.api.arranque
    s.api.arranque = () => new Promise(r => { soltar = () => r(structuredClone(s.base)) })
    void motor.refrescar()
    await quieto()
    await motor.hacer(venta())
    soltar()
    s.api.arranque = original
    await quieto()
    expect(gaseosas(motor.leer().base)).toBe(8)
  })
})

describe('lo pendiente sumado a lo último de la API', () => {
  const comun = { fecha: '2026-12-28T10:00:00.000Z', miembroId: null, sinConexion: false }
  const conCaja = aplicar(base(), { ...comun, tipo: 'abrir_caja', id: 'c', montoInicial: 1000 })
  it('lo fiado va a la cuenta del cliente y no al cajón; su pago en efectivo, sí', () => {
    let b = aplicar(conCaja, { ...comun, ...venta({ clienteId: 'cli-1', fiado: 2000, pagos: [{ metodo: 'CASH', monto: 1000 }] } as Partial<OperacionNueva>) } as Operacion)
    expect(b.clientes[0].saldo).toBe(3000)
    expect(b.caja).toMatchObject({ esperado: 2000, ventas: { total: 3000, fiado: 2000 } })
    b = aplicar(b, { ...comun, tipo: 'cobro_fiado', id: 'x', cajaId: 'c', clienteId: 'cli-1', monto: 500, metodo: 'CASH', nota: null })
    b = aplicar(b, { ...comun, tipo: 'cobro_fiado', id: 'y', cajaId: 'c', clienteId: 'cli-1', monto: 500, metodo: 'TRANSFER', nota: null })
    expect(b.clientes[0].saldo).toBe(2000)
    expect(b.caja).toMatchObject({ esperado: 2500, efectivoFiado: 500, porMedio: [{ metodo: 'CASH', monto: 1500 }, { metodo: 'TRANSFER', monto: 500 }] })
  })
  it('un retiro baja lo que tiene que haber y queda anotado con quién', () => {
    const b = aplicar(conCaja, { ...comun, tipo: 'movimiento', id: 'r', cajaId: 'c', clase: 'RETIRO', monto: 300, concepto: 'Proveedor' }, 'Ana')
    expect(b.caja).toMatchObject({ esperado: 700, retiros: 300, movimientos: [{ id: 'r', quien: 'Ana' }] })
  })
  it('a lo que no se le lleva el stock no se le inventa uno, y vender sin stock lo deja en negativo', () => {
    const b = aplicar(base(), { ...comun, ...venta({ renglones: [{ varianteId: 'gaseosa', nombre: 'g', detalle: null, cantidad: 12, precio: 250 }, { varianteId: 'alfajor', nombre: 'a', detalle: null, cantidad: 1, precio: 0 }] } as Partial<OperacionNueva>) } as Operacion)
    expect(b.productos.map(p => p.stock)).toEqual([-2, null])
  })
})
