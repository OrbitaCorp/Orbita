// Los dos pasos propios de Traslados: a dónde lleva y en qué. Con esto la página nace armada y no vacía.
//   Destinos   al menos uno. Con la ciudad base se ofrecen los de siempre, que se suman con un toque. El precio es
//              opcional: vacío es "A consultar", como en la página.
//   Vehículos  opcional. Un remisero con un solo auto carga ese; el que no tiene la foto a mano, sigue de largo.
// Un lugar conocido trae su foto del catálogo (fotosDestinos.ts); se cambia por una propia o se saca. Las propias se achican
// en el navegador, y todas viajan con el alta (altaTraslados.ts).
import { useRef, useState, type ChangeEvent } from 'react'
import { Camera, ChevronDown, LoaderCircle, Plus, Trash2, X } from 'lucide-react'
import { achicarFoto } from '@/lib/achicarImagen'
import { destinosSugeridos, masDestinos } from './altaTraslados'
import { MensajeError } from './campos'
import { esDeCatalogo, fotoDeCatalogo, renombrar } from './fotosDestinos'
import { MAX_DESTINOS_ALTA, MAX_VEHICULOS_ALTA, plano, type DestinoAlta, type Errores, type VehiculoAlta } from './modelo'

// Lo que tarda la animación de salida (tuobServSale): recién ahí se saca la fila.
const MS_SALIDA = 240
const ANCHO_FOTO = 960

interface PropsLista<T> {
  /** Recibe una función sobre la lista vigente (como setState): quitar una fila o achicar una foto terminan después del clic. */
  onCambio: (cambio: (l: T[]) => T[]) => void
  errores: Errores
  /** Ya se apretó "Continuar" en este paso: se muestran todos los errores. */
  intentado: boolean
}

let ultimoId = 0
/** Único aunque se vuelva a entrar al paso con filas ya cargadas. */
const idNuevo = () => `nuevo-${Date.now().toString(36)}-${++ultimoId}`

/** Editar, quitar (con su salida) y qué filas ya se tocaron: lo mismo para destinos y vehículos. */
function useFilas<T extends { id: string }>(onCambio: PropsLista<T>['onCambio']) {
  const [saliendo, setSaliendo] = useState<string[]>([])
  const [tocados, setTocados] = useState<string[]>([])
  return {
    saliendo,
    tocados,
    tocar: (id: string) => setTocados(t => (t.includes(id) ? t : [...t, id])),
    editar: (id: string, cambio: Partial<T>) => onCambio(l => l.map(x => (x.id === id ? { ...x, ...cambio } : x))),
    quitar: (id: string) => {
      setSaliendo(x => [...x, id])
      window.setTimeout(() => {
        onCambio(l => l.filter(x => x.id !== id))
        setSaliendo(x => x.filter(y => y !== id))
      }, MS_SALIDA)
    },
  }
}

/** La foto de una fila: un cuadro que se toca para elegirla, y otra vez para cambiarla. */
function Foto({ foto, de, onFoto, onFallo }: { foto: string; de: string; onFoto: (f: string) => void; onFallo: (fallo: boolean) => void }) {
  const archivo = useRef<HTMLInputElement>(null)
  const [cargando, setCargando] = useState(false)
  const elegir = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // así se puede volver a elegir el mismo archivo
    if (!f) return
    setCargando(true)
    onFallo(false)
    try { onFoto(await achicarFoto(f, ANCHO_FOTO)) } catch { onFallo(true) } finally { setCargando(false) }
  }
  return (
    <>
      <input ref={archivo} type="file" accept="image/*" onChange={elegir} hidden tabIndex={-1} aria-hidden />
      <button type="button" className="tuob-foto" onClick={() => archivo.current?.click()} aria-busy={cargando} aria-label={`${foto ? 'Cambiar' : 'Subir'} la foto de ${de}`}>
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element -- data URL recién achicada, o la del catálogo, que ya viene chica
          <img src={foto} alt="" />
        )}
        {cargando ? <LoaderCircle size={18} className="tuob-girando" aria-hidden /> : !foto && <><Camera size={18} strokeWidth={1.7} aria-hidden /><span>Foto</span></>}
      </button>
    </>
  )
}

const FALLO_FOTO = 'No pudimos leer esa foto. Probá con un JPG o un PNG.'

function Lugares({ lugares, onSumar }: { lugares: string[]; onSumar: (nombre: string) => void }) {
  return (
    <div className="tuob-lugares">
      {lugares.map(s => <button key={s} type="button" onClick={() => onSumar(s)}><Plus size={14} aria-hidden /> {s}</button>)}
    </div>
  )
}

export function PasoDestinos({ destinos, ciudad, onCambio, errores, intentado }: PropsLista<DestinoAlta> & { destinos: DestinoAlta[]; ciudad: string }) {
  const { saliendo, tocados, tocar, editar, quitar } = useFilas(onCambio)
  const [falloFoto, setFalloFoto] = useState<string | null>(null)
  const lista = useRef<HTMLUListElement>(null)
  const lleno = destinos.length >= MAX_DESTINOS_ALTA
  const cargados = new Set(destinos.map(x => plano(x.nombre.trim())))
  const sinCargar = (l: string[]) => l.filter(s => !cargados.has(plano(s)))
  const sugeridos = sinCargar(destinosSugeridos(ciudad))
  const zonas = masDestinos(ciudad).map(z => ({ ...z, lugares: sinCargar(z.lugares) })).filter(z => z.lugares.length > 0)
  const [verMas, setVerMas] = useState(false)

  const agregar = (nombre = '') => {
    const id = idNuevo()
    onCambio(l => [...l, { id, nombre, precio: 0, foto: fotoDeCatalogo(nombre) }])
    // Uno en blanco se escribe; uno sugerido ya tiene nombre y le falta el precio, que es opcional: no se roba el foco.
    if (!nombre) requestAnimationFrame(() => lista.current?.querySelector<HTMLInputElement>(`#tuob-dest-${id}-nombre`)?.focus())
  }

  return (
    <div className="tuob-ancho tuob-ancho--destinos">
      {(sugeridos.length > 0 || zonas.length > 0) && !lleno && (
        <div className="tuob-sugeridos" role="group" aria-labelledby="tuob-sugeridos">
          <p id="tuob-sugeridos">Sumá con un toque los que hacés:</p>
          {sugeridos.length > 0 && <Lugares lugares={sugeridos} onSumar={agregar} />}
          {zonas.length > 0 && (
            <button type="button" className="tuob-ver-mas" aria-expanded={verMas} aria-controls="tuob-zonas" onClick={() => setVerMas(v => !v)}>
              {verMas ? 'Ver menos lugares' : 'Ver más lugares'} <ChevronDown size={16} aria-hidden />
            </button>
          )}
          <div id="tuob-zonas" hidden={!verMas}>
            {zonas.map(z => (
              <div key={z.zona} className="tuob-zona" role="group" aria-label={z.zona}>
                <p aria-hidden>{z.zona}</p>
                <Lugares lugares={z.lugares} onSumar={agregar} />
              </div>
            ))}
          </div>
        </div>
      )}

      {destinos.length > 0 && (
        <div className="tuob-serv-cab tuob-serv-cab--destino" aria-hidden><span>Foto</span><span>Destino</span><span>Precio desde</span></div>
      )}
      <ul className="tuob-serv-lista" ref={lista}>
        {destinos.map(x => {
          const error = (intentado || tocados.includes(x.id)) ? errores[`destino-${x.id}`] : undefined
          const base = `tuob-dest-${x.id}`
          return (
            <li key={x.id} className="tuob-serv tuob-serv--destino" data-saliendo={saliendo.includes(x.id)}>
              <div className="tuob-foto-caja">
                <Foto foto={x.foto} de={x.nombre || 'este destino'} onFoto={foto => editar(x.id, { foto })} onFallo={f => setFalloFoto(f ? x.id : null)} />
                {x.foto && (
                  <button type="button" className="tuob-foto-sacar" onClick={() => editar(x.id, { foto: '' })} aria-label={`Sacar la foto de ${x.nombre || 'este destino'}`} title="Sacar la foto">
                    <X size={13} strokeWidth={2.4} aria-hidden />
                  </button>
                )}
              </div>
              <div className="tuob-campo">
                <label htmlFor={`${base}-nombre`} className="tuob-serv-label">Destino</label>
                <input id={`${base}-nombre`} className="tuob-input" value={x.nombre} placeholder="Ej: Aeropuerto" maxLength={80}
                  onChange={e => editar(x.id, renombrar(x, e.target.value))} onBlur={() => tocar(x.id)}
                  aria-invalid={error ? true : undefined} aria-describedby={error ? `${base}-error` : undefined} />
                {error && <MensajeError id={`${base}-error`}>{error}</MensajeError>}
                {falloFoto === x.id && <MensajeError id={`${base}-foto`}>{FALLO_FOTO}</MensajeError>}
              </div>
              <div className="tuob-campo">
                <label htmlFor={`${base}-precio`} className="tuob-serv-label">Precio desde</label>
                <span className="tuob-control">
                  <span className="tuob-prefijo" aria-hidden>$</span>
                  <input id={`${base}-precio`} className="tuob-input tuob-input--prefijo tuob-input--mono" inputMode="numeric" autoComplete="off"
                    value={x.precio === 0 ? '' : x.precio.toLocaleString('es-AR')} placeholder="A consultar"
                    onChange={e => editar(x.id, { precio: Math.min(99_999_999, Number(e.target.value.replace(/\D/g, '')) || 0) })} />
                </span>
              </div>
              <button type="button" className="tuob-quitar" onClick={() => quitar(x.id)} aria-label={`Quitar ${x.nombre || 'destino sin nombre'}`} title="Quitar">
                <Trash2 size={17} strokeWidth={1.8} aria-hidden />
              </button>
            </li>
          )
        })}
      </ul>

      {intentado && errores.destinos && <div style={{ marginTop: 10 }}><MensajeError id="tuob-destinos-error">{errores.destinos}</MensajeError></div>}

      {lleno
        ? <p className="tuob-ayuda" style={{ marginTop: 12 }}>Con {MAX_DESTINOS_ALTA} alcanza para empezar. En tu panel podés sumar todos los que quieras.</p>
        : <button type="button" className="tuob-agregar" onClick={() => agregar()}><Plus size={17} aria-hidden /> {destinos.length ? 'Agregar otro destino' : 'Escribir un destino'}</button>}
      <p className="tuob-ayuda" style={{ marginTop: 12 }}>
        {destinos.some(x => esDeCatalogo(x.foto)) && 'Las fotos de los lugares las ponemos nosotros: tocá una para cambiarla por la tuya. '}
        La foto y el precio son opcionales. Sin precio, la página dice «A consultar».
      </p>
    </div>
  )
}

export function PasoFlota({ flota, onCambio, errores, intentado }: PropsLista<VehiculoAlta> & { flota: VehiculoAlta[] }) {
  const { saliendo, tocados, tocar, editar, quitar } = useFilas(onCambio)
  const [falloFoto, setFalloFoto] = useState<string | null>(null)
  const lista = useRef<HTMLUListElement>(null)
  const lleno = flota.length >= MAX_VEHICULOS_ALTA

  const agregar = () => {
    const id = idNuevo()
    onCambio(l => [...l, { id, nombre: '', pasajeros: 4, valijas: 0, aire: false, foto: '' }])
    requestAnimationFrame(() => lista.current?.querySelector<HTMLInputElement>(`#tuob-veh-${id}-nombre`)?.focus())
  }

  return (
    <div className="tuob-ancho tuob-ancho--form">
      <ul className="tuob-serv-lista" ref={lista}>
        {flota.map(v => {
          const error = (intentado || tocados.includes(v.id)) ? errores[`vehiculo-${v.id}`] : undefined
          const base = `tuob-veh-${v.id}`
          return (
            <li key={v.id} className="tuob-serv tuob-serv--vehiculo" data-saliendo={saliendo.includes(v.id)}>
              <Foto foto={v.foto} de={v.nombre || 'este vehículo'} onFoto={foto => editar(v.id, { foto })} onFallo={f => setFalloFoto(f ? v.id : null)} />
              <div className="tuob-vehiculo">
                <div className="tuob-campo">
                  <label htmlFor={`${base}-nombre`}>Marca y modelo</label>
                  <input id={`${base}-nombre`} className="tuob-input" value={v.nombre} placeholder="Ej: Chevrolet Prisma" maxLength={60}
                    onChange={e => editar(v.id, { nombre: e.target.value })} onBlur={() => tocar(v.id)}
                    aria-invalid={error ? true : undefined} aria-describedby={error ? `${base}-error` : undefined} />
                  {error && <MensajeError id={`${base}-error`}>{error}</MensajeError>}
                  {falloFoto === v.id && <MensajeError id={`${base}-foto`}>{FALLO_FOTO}</MensajeError>}
                </div>
                <div className="tuob-vehiculo-datos">
                  {([['pasajeros', 'Pasajeros'], ['valijas', 'Valijas']] as const).map(([campo, label]) => (
                    <div key={campo} className="tuob-campo">
                      <label htmlFor={`${base}-${campo}`}>{label}</label>
                      <input id={`${base}-${campo}`} className="tuob-input tuob-input--mono" inputMode="numeric" autoComplete="off" maxLength={2}
                        value={v[campo] || ''} placeholder="Sin decir" onChange={e => editar(v.id, { [campo]: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
                    </div>
                  ))}
                  <label className="tuob-aire">
                    <input type="checkbox" checked={v.aire} onChange={e => editar(v.id, { aire: e.target.checked })} />
                    Con aire
                  </label>
                </div>
              </div>
              <button type="button" className="tuob-quitar" onClick={() => quitar(v.id)} aria-label={`Quitar ${v.nombre || 'vehículo sin nombre'}`} title="Quitar">
                <Trash2 size={17} strokeWidth={1.8} aria-hidden />
              </button>
            </li>
          )
        })}
      </ul>

      {lleno
        ? <p className="tuob-ayuda" style={{ marginTop: 12 }}>Con {MAX_VEHICULOS_ALTA} alcanza para empezar. En tu panel podés cargar hasta 12.</p>
        : <button type="button" className="tuob-agregar" onClick={agregar}><Plus size={17} aria-hidden /> {flota.length ? 'Agregar otro vehículo' : 'Agregar mi vehículo'}</button>}
      <p className="tuob-ayuda" style={{ marginTop: 12 }}>Una foto tuya, sacada de día y con el auto limpio, vale más que una de internet: es el que va a pasar a buscarlos.</p>
    </div>
  )
}
