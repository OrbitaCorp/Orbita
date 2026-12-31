import { claveDeIntento } from '@/lib/reservasApi/cliente'
import type { PosApi } from './api'
import { PosApiError } from './api'
import { aplicar } from './aplicar'
import type { Local } from './local'
import type { Base, EnCola, Operacion, OperacionNueva, Quien, Resultado } from './tipos'

// Lo que mantiene viva a la caja. Todo lo que se hace en el mostrador pasa por `hacer`: primero queda guardado en el
// navegador, después se ve en pantalla y recién ahí se manda. Con internet son décimas de segundo; sin internet queda en
// la cola y se manda solo cuando vuelve, en el mismo orden. Es el mismo camino en los dos casos.

export type Conexion = 'conectada' | 'sin_internet' | 'sin_sesion'

export interface Estado {
  /** Lo último de la API con lo pendiente sumado. null: todavía no hay nada para vender. */
  base: Base | null
  cola: EnCola[]
  conexion: Conexion
  enviando: boolean
  /** El número que la API le puso a cada venta de esta sesión, por su id. */
  numeros: Record<string, number>
  /** Por qué no se pudo traer nada la primera vez. */
  falla: string | null
  /** Cuál de las cajas del local es este dispositivo. '' es la principal. */
  puesto: string
  /** En qué sucursal está este dispositivo. '' es la principal. */
  sucursal: string
}
/**
 * Cómo se llama esta caja para los cobros con QR y posnet: fuera de la principal lleva adelante cuál es la sucursal, porque
 * dos pueden tener una «Caja 2». La misma cuenta está en apps/api/src/pos/dominio/sucursal.ts.
 */
export const claveDeCaja = ({ puesto, sucursal }: Pick<Estado, 'puesto'> & { sucursal?: string }): string => (sucursal ? `${sucursal.slice(0, 8)}/${puesto}` : puesto)
/** Dónde se acuerda este dispositivo de qué caja es, o de en qué sucursal está. */
export interface Puesto { leer: () => string; guardar: (p: string) => void }

const LOTE = 25
const INTENTOS = 8
const ESPERAS = [2_000, 5_000, 10_000, 20_000, 30_000]
export const pendientes = (cola: EnCola[]): EnCola[] => cola.filter(x => !x.problema)
export const conProblema = (cola: EnCola[]): EnCola[] => cola.filter(x => x.problema)

export class Motor {
  private estado: Estado = { base: null, cola: [], conexion: 'conectada', enviando: false, numeros: {}, falla: null, puesto: '', sucursal: '' }
  private oyentes = new Set<() => void>()
  /** Lo último de la API, sin lo pendiente. */
  private cruda: Base | null = null
  private turno: Promise<unknown> = Promise.resolve()
  private enFila = false
  private fallos = 0
  private reloj: ReturnType<typeof setTimeout> | null = null
  private canal: BroadcastChannel | null = null
  private apagado = false
  private ultimoRefresco = 0

  constructor(private readonly local: Local, private readonly api: Pick<PosApi, 'arranque' | 'sincronizar'>, private readonly quien: Quien, private readonly clave = '', private readonly puesto: Puesto = enLaMemoria(), private readonly sucursal: Puesto = enLaMemoria()) { this.estado.puesto = puesto.leer() }

  leer = (): Estado => this.estado
  escuchar = (f: () => void): (() => void) => { this.oyentes.add(f); return () => { this.oyentes.delete(f) } }
  get durable() { return this.local.durable }
  private poner(cambio: Partial<Estado>) {
    this.estado = { ...this.estado, ...cambio }
    for (const f of this.oyentes) f()
  }

  async arrancar(): Promise<void> {
    await this.releer()
    if (this.clave && typeof BroadcastChannel !== 'undefined') {
      // Otra pestaña con la misma caja: lo que hace una se ve en la otra.
      this.canal = new BroadcastChannel(`orbita-pos-${this.clave}`)
      this.canal.onmessage = () => { void this.releer() }
    }
    await this.refrescar()
  }
  apagar() {
    this.apagado = true
    if (this.reloj) clearTimeout(this.reloj)
    this.canal?.close()
    this.oyentes.clear()
  }

  private async releer() {
    const g = await this.local.leer()
    if (this.apagado) return
    this.cruda = g.base
    const [puesto, sucursal] = [this.puesto.leer(), this.sucursal.leer()]
    if (this.estado.puesto !== puesto || this.estado.sucursal !== sucursal) this.poner({ puesto, sucursal })
    // Lo que se hizo mientras se leía no está en lo leído: se conserva.
    const tope = g.cola.at(-1)?.seq ?? 0
    this.mostrar([...g.cola.filter(x => x.negocioId === this.quien.negocioId), ...this.estado.cola.filter(x => x.seq > tope)])
  }
  private mostrar(cola: EnCola[], ademas: Partial<Estado> = {}) {
    const base = this.cruda && pendientes(cola).reduce((b, x) => aplicar(b, x.op, this.quien.nombre), this.cruda)
    this.poner({ ...ademas, base, cola })
  }
  private avisarPestanas() { this.canal?.postMessage('cambio') }

  /** Algo que se hizo en el mostrador. Vuelve cuando ya está guardado en este dispositivo. */
  async hacer(nueva: OperacionNueva): Promise<Operacion> {
    const op = { ...nueva, fecha: new Date().toISOString(), miembroId: this.quien.miembroId, sinConexion: this.estado.conexion !== 'conectada', puesto: this.estado.puesto, ...(this.estado.sucursal && { sucursal: this.estado.sucursal }) } as Operacion
    const fila = await this.local.encolar(this.quien.negocioId, op)
    this.poner({ cola: [...this.estado.cola, fila], base: this.estado.base && aplicar(this.estado.base, op, this.quien.nombre) })
    this.avisarPestanas()
    void this.enviar()
    return op
  }

  // ─── Mandar y traer, de a uno ───

  /** Mandar y traer no se pisan: si no, lo recién mandado podría faltar en lo que se trae. */
  private enTurno<T>(f: () => Promise<T>): Promise<T> {
    const sale = this.turno.then(f, f)
    this.turno = sale.catch(() => undefined)
    return sale
  }

  enviar(): Promise<void> {
    if (this.enFila || this.apagado) return this.turno.then(() => undefined)
    this.enFila = true
    return this.enTurno(async () => {
      this.enFila = false
      let hayQueRefrescar = false
      this.poner({ enviando: true })
      try {
        for (;;) {
          const lote = pendientes(this.estado.cola).slice(0, LOTE)
          if (!lote.length || this.apagado) break
          const { resultados } = await this.api.sincronizar(lote.map(x => x.op))
          this.conectada()
          const quedo = await this.anotar(lote, resultados)
          hayQueRefrescar ||= quedo.refrescar
          if (!quedo.avanzo) { this.reintentarLuego(lote[0].intentos); break }
        }
      } catch (e) { this.sinRespuesta(e) } finally { this.poner({ enviando: false }) }
      if (hayQueRefrescar) void this.refrescar()
    })
  }

  private async anotar(lote: EnCola[], resultados: Resultado[]): Promise<{ avanzo: boolean; refrescar: boolean }> {
    let avanzo = false
    let refrescar = false
    for (const [i, r] of resultados.entries()) {
      const x = lote[i]
      if (!x) break
      if (r.estado === 'ok') {
        const mia = await this.local.confirmar(x.seq, b => aplicar(b, x.op, this.quien.nombre))
        // Lo que se ve no cambia: ya estaba sumado como pendiente. Si la confirmó otra pestaña, su base ya la tiene.
        if (mia && this.cruda) this.cruda = aplicar(this.cruda, x.op, this.quien.nombre)
        this.poner({ cola: this.estado.cola.filter(c => c.seq !== x.seq), ...(r.numero ? { numeros: { ...this.estado.numeros, [x.op.id]: r.numero } } : {}) })
        avanzo = true
        // La API la acomodó de otra forma (otra caja, otro precio, menos stock): se trae cómo quedó.
        if (!mia || r.avisos?.length || x.op.tipo === 'cerrar_caja') refrescar = true
      } else {
        const intentos = x.intentos + 1
        const problema = r.estado === 'rechazada' || intentos >= INTENTOS ? r.motivo ?? 'No se pudo guardar.' : null
        await this.local.marcar(x.seq, { intentos, problema })
        this.mostrar(this.estado.cola.map(c => (c.seq === x.seq ? { ...c, intentos, problema } : c)))
        if (problema) avanzo = true
        else break
      }
    }
    this.avisarPestanas()
    return { avanzo, refrescar }
  }

  /**
   * Trae lo último. Antes manda lo pendiente: si una venta entró pero se cortó la respuesta, la API ya la tiene contada y
   * traer primero la sumaría dos veces.
   */
  async refrescar(): Promise<void> {
    if (pendientes(this.estado.cola).length) {
      await this.enviar()
      if (pendientes(this.estado.cola).length) return
    }
    await this.enTurno(async () => {
      if (this.apagado) return
      try {
        let base = await this.api.arranque(this.estado.puesto)
        // Se cerró la sucursal en la que estaba: la API ya contestó con la principal.
        if (this.estado.sucursal && base.sucursal !== this.estado.sucursal) this.ponerSucursal('')
        // Le sacaron o le cambiaron el nombre a esta caja: vuelve a ser la principal.
        if (this.estado.puesto && !base.config.puestos?.includes(this.estado.puesto)) { this.ponerPuesto(''); base = await this.api.arranque() }
        if (this.apagado) return
        this.cruda = base
        this.ultimoRefresco = Date.now()
        this.conectada()
        await this.local.guardarBase(base)
        this.mostrar(this.estado.cola, { falla: null })
        this.avisarPestanas()
      } catch (e) { this.sinRespuesta(e) }
    })
  }
  /** Pasar este dispositivo a otra caja o a otra sucursal. Con todo mandado: lo pendiente es de donde se hizo. */
  async cambiarPuesto(puesto: string, sucursal = this.estado.sucursal): Promise<boolean> {
    if (this.estado.cola.length || this.estado.conexion !== 'conectada') return false
    const antes = this.estado
    this.ponerPuesto(puesto)
    this.ponerSucursal(sucursal)
    await this.refrescar()
    if (this.leer().conexion === 'conectada') return true
    this.ponerPuesto(antes.puesto)
    this.ponerSucursal(antes.sucursal)
    return false
  }
  private ponerPuesto(puesto: string) { this.puesto.guardar(puesto); this.poner({ puesto }) }
  private ponerSucursal(sucursal: string) { this.sucursal.guardar(sucursal); this.poner({ sucursal }) }

  /** Al volver a la pestaña o cada tanto: solo si hace falta. */
  refrescarSiHaceRato(ms: number) { if (Date.now() - this.ultimoRefresco > ms) void this.refrescar() }

  /** El navegador avisó que volvió internet, o alguien tocó "Probar ahora". */
  probarAhora() {
    if (this.reloj) { clearTimeout(this.reloj); this.reloj = null }
    void this.refrescar()
  }
  seCortoInternet() { this.poner({ conexion: 'sin_internet' }); this.reintentarLuego() }

  private conectada() {
    this.fallos = 0
    if (this.estado.conexion !== 'conectada') this.poner({ conexion: 'conectada' })
  }
  private sinRespuesta(e: unknown) {
    const error = e instanceof PosApiError ? e : null
    const falla = this.estado.base ? null : error?.message ?? 'No pudimos abrir la caja. Probá de nuevo.'
    if (error?.status === 401) { this.poner({ conexion: 'sin_sesion', falla }); return }
    // Un "no" de la API (403, 400) no es falta de internet, pero tampoco se arregla insistiendo rápido.
    this.poner({ falla, ...(!error || error.pasajero ? { conexion: 'sin_internet' as const } : {}) })
    this.reintentarLuego()
  }
  private reintentarLuego(vuelta = this.fallos++) {
    if (this.reloj || this.apagado) return
    this.reloj = setTimeout(() => { this.reloj = null; void this.refrescar() }, ESPERAS[Math.min(vuelta, ESPERAS.length - 1)])
  }

  // ─── Lo que quedó con problema ───

  async reintentar(seq: number) {
    await this.local.marcar(seq, { intentos: 0, problema: null })
    this.mostrar(this.estado.cola.map(c => (c.seq === seq ? { ...c, intentos: 0, problema: null } : c)))
    void this.enviar()
  }
  async descartar(seq: number) {
    await this.local.descartar(seq)
    this.mostrar(this.estado.cola.filter(c => c.seq !== seq))
    this.avisarPestanas()
  }
}

export const nuevoId = claveDeIntento

function enLaMemoria(): Puesto { let p = ''; return { leer: () => p, guardar: x => { p = x } } }
/** Se guarda aparte de la base: al cerrar sesión se borra la base, y esta computadora sigue siendo la misma caja. */
export const puestoDe = (negocioId: string): Puesto => enElNavegador(`orbita-pos-puesto:${negocioId}`)
export const sucursalDe = (negocioId: string): Puesto => enElNavegador(`orbita-pos-sucursal:${negocioId}`)
function enElNavegador(clave: string): Puesto {
  const memoria = enLaMemoria()
  return {
    leer: () => { try { return localStorage.getItem(clave) ?? '' } catch { return memoria.leer() } },
    guardar: p => { memoria.guardar(p); try { localStorage.setItem(clave, p) } catch { /* sin lugar o en incógnito: vale para esta pestaña */ } },
  }
}
