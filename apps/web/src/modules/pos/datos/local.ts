import type { Base, EnCola, Operacion, Quien } from './tipos'
import type { EnEspera, Ticket } from './ticket'

// Lo que la caja guarda en este navegador (IndexedDB): lo último que mandó la API, la cola de lo que se hizo y todavía no
// llegó, y la venta a medio armar. La cola es lo único que no está en otro lado: no se borra hasta que la API la confirma.

export interface Mostrador { ticket: Ticket; espera: EnEspera[] }
export interface Guardado { quien: Quien | null; base: Base | null; mostrador: Mostrador | null; cola: EnCola[] }

export interface Local {
  /** false: el navegador no deja guardar (modo privado, disco lleno). Se puede vender con internet, pero no sin. */
  readonly durable: boolean
  leer(): Promise<Guardado>
  encolar(negocioId: string, op: Operacion): Promise<EnCola>
  /** La API la tiene: sale de la cola y queda sumada a la base, todo junto. false si ya había salido (otra pestaña). */
  confirmar(seq: number, sumar: (b: Base) => Base): Promise<boolean>
  marcar(seq: number, cambio: Partial<Pick<EnCola, 'intentos' | 'problema'>>): Promise<void>
  descartar(seq: number): Promise<void>
  guardarBase(b: Base): Promise<void>
  guardarQuien(q: Quien): Promise<void>
  guardarMostrador(m: Mostrador): Promise<void>
  /** Al cerrar sesión o al entrar otro negocio: se va todo menos la cola. */
  olvidar(): Promise<void>
}

const pedir = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error ?? new Error('IndexedDB')) })
const terminar = (tx: IDBTransaction): Promise<void> => new Promise((ok, mal) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => mal(tx.error ?? new Error('IndexedDB')) })

function abrir(nombre: string): Promise<IDBDatabase> {
  const r = indexedDB.open(nombre, 1)
  r.onupgradeneeded = () => {
    r.result.createObjectStore('kv')
    r.result.createObjectStore('cola', { keyPath: 'seq', autoIncrement: true })
  }
  return pedir(r)
}

function enIndexedDb(db: IDBDatabase): Local {
  const escribir = async (tiendas: string[], fn: (tx: IDBTransaction) => void) => {
    // strict: la venta está en el disco antes de decir "listo", aunque se corte la luz un segundo después.
    const tx = db.transaction(tiendas, 'readwrite', { durability: 'strict' })
    const fin = terminar(tx)
    fn(tx)
    await fin
  }
  const guardar = (clave: string, valor: unknown) => escribir(['kv'], tx => { tx.objectStore('kv').put(valor, clave) })
  return {
    durable: true,
    async leer() {
      const tx = db.transaction(['kv', 'cola'], 'readonly')
      const kv = tx.objectStore('kv')
      const [quien, base, mostrador, cola] = await Promise.all([pedir(kv.get('quien')), pedir(kv.get('base')), pedir(kv.get('mostrador')), pedir(tx.objectStore('cola').getAll())])
      return { quien: quien ?? null, base: base ?? null, mostrador: mostrador ?? null, cola }
    },
    async encolar(negocioId, op) {
      const fila = { negocioId, op, intentos: 0, problema: null }
      let seq = 0
      await escribir(['cola'], tx => { const r = tx.objectStore('cola').add(fila); r.onsuccess = () => { seq = Number(r.result) } })
      return { ...fila, seq }
    },
    async confirmar(seq, sumar) {
      let estaba = false
      await escribir(['kv', 'cola'], tx => {
        const cola = tx.objectStore('cola')
        const kv = tx.objectStore('kv')
        const r = cola.get(seq)
        r.onsuccess = () => {
          if (!r.result) return
          estaba = true
          cola.delete(seq)
          const b = kv.get('base')
          b.onsuccess = () => { if (b.result) kv.put(sumar(b.result as Base), 'base') }
        }
      })
      return estaba
    },
    marcar: (seq, cambio) => escribir(['cola'], tx => {
      const s = tx.objectStore('cola')
      const r = s.get(seq)
      r.onsuccess = () => { if (r.result) s.put({ ...(r.result as EnCola), ...cambio }) }
    }),
    descartar: seq => escribir(['cola'], tx => { tx.objectStore('cola').delete(seq) }),
    guardarBase: b => guardar('base', b),
    guardarQuien: q => guardar('quien', q),
    guardarMostrador: m => guardar('mostrador', m),
    olvidar: () => escribir(['kv'], tx => { tx.objectStore('kv').clear() }),
  }
}

/** Lo mismo en la memoria de la pestaña: si el navegador no deja guardar, y para los tests. */
export function enMemoria(): Local {
  const g: Guardado = { quien: null, base: null, mostrador: null, cola: [] }
  let serie = 0
  return {
    durable: false,
    leer: async () => ({ ...g, cola: [...g.cola] }),
    encolar: async (negocioId, op) => { const f: EnCola = { seq: ++serie, negocioId, op, intentos: 0, problema: null }; g.cola = [...g.cola, f]; return f },
    confirmar: async (seq, sumar) => {
      if (!g.cola.some(x => x.seq === seq)) return false
      g.cola = g.cola.filter(x => x.seq !== seq)
      if (g.base) g.base = sumar(g.base)
      return true
    },
    marcar: async (seq, cambio) => { g.cola = g.cola.map(x => (x.seq === seq ? { ...x, ...cambio } : x)) },
    descartar: async seq => { g.cola = g.cola.filter(x => x.seq !== seq) },
    guardarBase: async b => { g.base = b },
    guardarQuien: async q => { g.quien = q },
    guardarMostrador: async m => { g.mostrador = m },
    olvidar: async () => { g.quien = null; g.base = null; g.mostrador = null },
  }
}

const abiertas = new Map<string, Promise<Local>>()
export function abrirLocal(clave: string): Promise<Local> {
  let l = abiertas.get(clave)
  if (!l) {
    l = (async () => {
      try {
        const db = await abrir(`orbita-pos-${clave}`)
        // Que el navegador no lo borre solo si le falta lugar.
        void navigator.storage?.persist?.().catch(() => false)
        return enIndexedDb(db)
      } catch {
        return enMemoria()
      }
    })()
    abiertas.set(clave, l)
  }
  return l
}
