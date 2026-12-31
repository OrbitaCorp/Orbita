// Cargar o cambiar muchos productos de una vez, desde un Excel. Primero se ve qué va a pasar y recién ahí se guarda.
import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { Modal, Nota, Segmentado } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { armarExcel, bajar, leerFilas } from '../datos/excel'
import { pesos } from '../datos/plata'
import { TANDA, comoCosto, hojaDeProductos, leerPlanilla, revisar, traeUnSoloPrecio, type FilaLeida, type Problema, type Revision } from '../datos/planilla'
import { nombreCompleto } from '../datos/producto'
import { Tabla } from './Tabla'
import { usePos } from './usePos'

const A_LA_VISTA = 50
type Paso = { es: 'elegir' } | { es: 'revisar'; archivo: string; buenas: FilaLeida[]; problemas: Problema[]; costo: boolean } | { es: 'cargar'; van: number; de: number } | { es: 'listo'; creados: number; actualizados: number; problemas: Problema[]; corte: string | null }
const cuantos = (n: number) => `${n.toLocaleString('es-AR')} ${n === 1 ? 'producto' : 'productos'}`

export function ImportarProductos({ onCerrar }: { onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [paso, setPaso] = useState<Paso>({ es: 'elegir' })
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState('')
  const elegir = useRef<HTMLInputElement>(null)
  const productos = base.productos

  const bajarPlanilla = async () => {
    try { bajar(await armarExcel([hojaDeProductos(productos, base.categorias)]), productos.length ? 'productos.xlsx' : 'planilla-de-productos.xlsx') } catch { avisar('No se pudo armar la planilla', 'Probá de nuevo.', 'error') }
  }
  const leer = async (archivo?: File) => {
    if (!archivo) return
    setLeyendo(true)
    setError('')
    try {
      const { buenas, problemas } = leerPlanilla(await leerFilas(archivo))
      setPaso({ es: 'revisar', archivo: archivo.name, buenas, problemas, costo: false })
    } catch (e) { setError((e as Error).message) }
    setLeyendo(false)
  }
  const cargar = async (r: Revision) => {
    const filas = [...r.nuevos, ...r.cambian]
    let creados = 0, actualizados = 0, corte: string | null = null
    const problemas = [...r.problemas]
    setPaso({ es: 'cargar', van: 0, de: filas.length })
    for (let i = 0; i < filas.length; i += TANDA) {
      const tanda = filas.slice(i, i + TANDA)
      try {
        const x = await posApi.importarProductos(tanda.map(f => f.datos))
        creados += x.creados
        actualizados += x.actualizados
        problemas.push(...x.errores.map(e => ({ fila: tanda[e.fila].fila, nombre: tanda[e.fila].datos.nombre, motivo: e.motivo })))
      } catch (e) { corte = (e as Error).message; break }
      setPaso({ es: 'cargar', van: Math.min(filas.length, i + TANDA), de: filas.length })
    }
    await motor.refrescar()
    setPaso({ es: 'listo', creados, actualizados, problemas: problemas.sort((a, b) => a.fila - b.fila), corte })
  }

  const otra = <button type="button" className="rv-btn" onClick={() => { setPaso({ es: 'elegir' }); setError('') }}>Elegir otro archivo</button>
  if (paso.es === 'cargar') return (
    <Modal titulo="Importando los productos" onCerrar={() => {}} ancho={480}>
      <div className="pos-pila" role="status">
        <progress className="pos-avance" value={paso.van} max={paso.de} aria-label="Cuánto va" />
        <p className="rv-bajada" style={{ margin: 0 }}><span className="pos-n">{paso.van.toLocaleString('es-AR')} de {paso.de.toLocaleString('es-AR')}</span>. No cierres esta página.</p>
      </div>
    </Modal>
  )
  if (paso.es === 'listo') return (
    <Modal titulo={paso.corte ? 'Se importó una parte' : 'Listo, se importó'} onCerrar={onCerrar} ancho={560} pie={<>{(paso.corte || paso.problemas.length > 0) && otra}<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button></>}>
      <div className="pos-pila">
        {paso.corte && <Nota tono="aviso">{paso.corte} Podés subir la misma planilla otra vez: lo que ya entró no se repite.</Nota>}
        <p className="rv-bajada" style={{ margin: 0 }}>{[paso.creados && `Se ${paso.creados === 1 ? 'cargó' : 'cargaron'} ${cuantos(paso.creados)} ${paso.creados === 1 ? 'nuevo' : 'nuevos'}`, paso.actualizados && `${paso.creados ? 'se' : 'Se'} ${paso.actualizados === 1 ? 'actualizó' : 'actualizaron'} ${cuantos(paso.actualizados)}`].filter(Boolean).join(' y ') || 'No se cargó ninguno'}.</p>
        <Problemas de={paso.problemas} />
      </div>
    </Modal>
  )
  if (paso.es === 'revisar') {
    const { costo } = paso
    const r = revisar(costo ? comoCosto(paso.buenas) : paso.buenas, productos)
    const problemas = [...paso.problemas, ...r.problemas].sort((a, b) => a.fila - b.fila)
    const van = r.nuevos.length + r.cambian.length
    const filas = loQuePasa(r, problemas, costo)
    return (
      <Modal titulo="Revisá antes de importar" onCerrar={onCerrar} ancho={960} pie={<>{otra}
        <button type="button" className="rv-btn rv-btn--primario" disabled={!van} onClick={() => void cargar({ ...r, problemas })}>{van ? `Importar ${cuantos(van)}` : 'No hay nada para importar'}</button></>}>
        <div className="pos-pila">
          <p className="rv-bajada">Leímos <b>{paso.archivo}</b>: {cuantos(van + problemas.length)}. {[r.nuevos.length && `${r.nuevos.length.toLocaleString('es-AR')} ${r.nuevos.length === 1 ? 'nuevo' : 'nuevos'}`, r.cambian.length && `${r.cambian.length.toLocaleString('es-AR')} que ya tenías`, problemas.length && `${problemas.length.toLocaleString('es-AR')} con problemas, que no se importan`].filter(Boolean).join(', ')}. Una celda vacía deja lo que había.</p>
          {productos.length > 0 && traeUnSoloPrecio(paso.buenas) && <div className="rv-campo"><span className="pos-rotulo">Los precios de este archivo son</span><Segmentado label="Los precios de este archivo son" valor={costo ? 'costo' : 'precio'} onChange={v => setPaso({ ...paso, costo: v === 'costo' })} opciones={[{ id: 'precio', label: 'Los que cobrás' }, { id: 'costo', label: 'Lo que te cuesta' }]} /></div>}
          <Tabla label="Qué va a pasar con cada producto" filas={filas.slice(0, A_LA_VISTA)} clave={f => `${f.fila}`} columnas={[
            { titulo: 'Producto', de: f => <><b>{f.nombre}</b>{f.motivo && <small>{f.motivo}</small>}</> },
            { titulo: costo ? 'Costo hoy' : 'Precio hoy', de: f => (f.hoy === null ? '—' : pesos(f.hoy)), der: true },
            { titulo: costo ? 'Costo nuevo' : 'Precio nuevo', de: f => (f.nuevo === null ? '—' : <b>{pesos(f.nuevo)}</b>), der: true, movil: 'lado' },
            { titulo: 'Qué pasa', de: f => <span style={f.motivo ? { color: 'var(--chip-error-fg)' } : undefined}>{f.que}</span>, der: true, movil: 'lado2' },
          ]} />
          {filas.length > A_LA_VISTA && <p className="rv-bajada">Y {(filas.length - A_LA_VISTA).toLocaleString('es-AR')} más.</p>}
        </div>
      </Modal>
    )
  }
  return (
    <Modal titulo="Importar Excel" onCerrar={onCerrar} ancho={560}>
      <div className="pos-pila">
        <button type="button" className="pos-soltar" disabled={leyendo} onClick={() => elegir.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void leer(e.dataTransfer.files[0]) }}>
          <Upload size={24} strokeWidth={1.6} aria-hidden />
          <b>{leyendo ? 'Leyendo…' : 'Arrastrá tu Excel acá, o tocá para elegirlo'}</b>
          <span>Sirve el tuyo como está: reconocemos las columnas. También la lista de tu proveedor.</span>
        </button>
        <input ref={elegir} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Excel de productos" onChange={e => { void leer(e.target.files?.[0]); e.target.value = '' }} />
        {error && <p className="rv-error" role="alert">{error}</p>}
        <div className="pos-enlaces"><span className="rv-muted pos-enlace-texto">{productos.length ? '¿Querés cambiar los que ya tenés?' : '¿No tenés ninguno?'}</span><button type="button" className="pos-enlace" onClick={() => void bajarPlanilla()}>{productos.length ? 'Bajar mis productos' : 'Bajá la planilla para completar'}</button></div>
      </div>
    </Modal>
  )
}

interface QuePasa { fila: number; nombre: string; hoy: number | null; nuevo: number | null; que: string; motivo?: string }
/** Primero lo que no entra, después lo que cambia de precio, lo nuevo y lo que sigue igual. */
function loQuePasa(r: Revision, problemas: Problema[], costo: boolean): QuePasa[] {
  const cual = (x: { precio?: number | null; costo?: number | null }) => (costo ? x.costo : x.precio) ?? null
  const ya = r.cambian.map((f): QuePasa => {
    const hoy = cual(f.suyo), nuevo = cual(f.datos) ?? hoy
    const pct = hoy && nuevo ? Math.round((nuevo / hoy - 1) * 100) : null
    return { fila: f.fila, nombre: nombreCompleto(f.suyo), hoy, nuevo, que: hoy === nuevo ? 'Queda igual' : !pct ? 'Cambia' : pct > 0 ? `Sube ${pct} %` : `Baja ${-pct} %` }
  })
  return [
    ...problemas.map(p => ({ fila: p.fila, nombre: p.nombre || `Fila ${p.fila}`, hoy: null, nuevo: null, que: 'No se importa', motivo: `${p.nombre ? `Fila ${p.fila}. ` : ''}${p.motivo}` })),
    ...ya.filter(f => f.hoy !== f.nuevo), ...r.nuevos.map(f => ({ fila: f.fila, nombre: f.datos.nombre, hoy: null, nuevo: cual(f.datos), que: 'Nuevo' })), ...ya.filter(f => f.hoy === f.nuevo),
  ]
}

export function Problemas({ de }: { de: Problema[] }) {
  if (!de.length) return null
  return (
    <div>
      <h3 className="rv-h3">{de.length === 1 ? 'Este no se carga' : `Estos ${de.length.toLocaleString('es-AR')} no se cargan`}</h3>
      <ul className="pos-problemas">{de.slice(0, A_LA_VISTA).map(p => <li key={`${p.fila}:${p.motivo}`}><b>Fila {p.fila}{p.nombre && `: ${p.nombre}`}</b><span>{p.motivo}</span></li>)}</ul>
      {de.length > A_LA_VISTA && <p className="rv-bajada" style={{ margin: '8px 0 0' }}>Y {(de.length - A_LA_VISTA).toLocaleString('es-AR')} más.</p>}
    </div>
  )
}
