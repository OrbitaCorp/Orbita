// Cargar o cambiar muchos productos de una vez, desde un Excel. Primero se ve qué va a pasar y recién ahí se guarda.
import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Kpi, Modal, Nota } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { armarExcel, bajar, leerFilas } from '../datos/excel'
import { TANDA, hojaDeProductos, leerPlanilla, revisar, type Problema, type Revision } from '../datos/planilla'
import { usePos } from './usePos'

const A_LA_VISTA = 50
type Paso = { es: 'elegir' } | { es: 'revisar'; archivo: string; r: Revision } | { es: 'cargar'; van: number; de: number } | { es: 'listo'; creados: number; actualizados: number; problemas: Problema[]; corte: string | null }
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
      const r = revisar(buenas, productos)
      setPaso({ es: 'revisar', archivo: archivo.name, r: { ...r, problemas: [...problemas, ...r.problemas].sort((a, b) => a.fila - b.fila) } })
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

  const otra = <button type="button" className="rv-btn" onClick={() => { setPaso({ es: 'elegir' }); setError('') }}>Elegir otra planilla</button>
  if (paso.es === 'cargar') return (
    <Modal titulo="Cargando los productos" onCerrar={() => {}} ancho={480}>
      <div className="pos-pila" role="status">
        <progress className="pos-avance" value={paso.van} max={paso.de} aria-label="Cuánto va" />
        <p className="rv-bajada" style={{ margin: 0 }}><span className="pos-n">{paso.van.toLocaleString('es-AR')} de {paso.de.toLocaleString('es-AR')}</span>. No cierres esta página.</p>
      </div>
    </Modal>
  )
  if (paso.es === 'listo') return (
    <Modal titulo={paso.corte ? 'Se cargó una parte' : 'Planilla cargada'} onCerrar={onCerrar} ancho={560} pie={<>{(paso.corte || paso.problemas.length > 0) && otra}<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button></>}>
      <div className="pos-pila">
        {paso.corte && <Nota tono="aviso">{paso.corte} Podés subir la misma planilla otra vez: lo que ya entró no se repite.</Nota>}
        <p className="rv-bajada" style={{ margin: 0 }}>{[paso.creados && `Se ${paso.creados === 1 ? 'cargó' : 'cargaron'} ${cuantos(paso.creados)} ${paso.creados === 1 ? 'nuevo' : 'nuevos'}`, paso.actualizados && `${paso.creados ? 'se' : 'Se'} ${paso.actualizados === 1 ? 'actualizó' : 'actualizaron'} ${cuantos(paso.actualizados)}`].filter(Boolean).join(' y ') || 'No se cargó ninguno'}.</p>
        <Problemas de={paso.problemas} />
      </div>
    </Modal>
  )
  if (paso.es === 'revisar') {
    const { nuevos, cambian, problemas } = paso.r
    const van = nuevos.length + cambian.length
    return (
      <Modal titulo="Revisá antes de cargar" bajada={paso.archivo} onCerrar={onCerrar} ancho={600} pie={<>{otra}
        <button type="button" className="rv-btn rv-btn--primario" disabled={!van} onClick={() => void cargar(paso.r)}>{van ? `Cargar ${cuantos(van)}` : 'No hay nada para cargar'}</button></>}>
        <div className="pos-pila">
          <div className="rv-kpis rv-kpis--3">
            <Kpi label="Nuevos" valor={nuevos.length} />
            <Kpi label="Se actualizan" valor={cambian.length} i={1} />
            <Kpi label="Con problemas" valor={problemas.length} tono={problemas.length ? 'aviso' : undefined} i={2} />
          </div>
          {cambian.length > 0 && <p className="rv-bajada" style={{ margin: 0 }}>A los que ya están se les cambia solo lo que trae la planilla. Una celda vacía deja lo que había.</p>}
          <Problemas de={problemas} />
        </div>
      </Modal>
    )
  }
  return (
    <Modal titulo="Importar desde Excel" onCerrar={onCerrar} ancho={560}>
      <div className="pos-pila">
        <ol className="pos-guia">
          <li>
            <b>{productos.length ? 'Bajá tus productos' : 'Bajá la planilla'}</b>
            <span>{productos.length ? 'Salen todos con su precio, costo y stock. Cambiá lo que quieras y agregá los nuevos abajo.' : 'Viene con dos de ejemplo: borralos y cargá los tuyos. Si ya tenés una lista en Excel, usá esa.'}</span>
            <button type="button" className="rv-btn" onClick={() => void bajarPlanilla()}><Download size={16} aria-hidden /> {productos.length ? 'Bajar mis productos' : 'Bajar la planilla'}</button>
          </li>
          <li>
            <b>Subila completa</b>
            <span>Hacen falta el nombre y el precio. Lo demás es opcional. Antes de guardar te mostramos qué va a cambiar.</span>
            <button type="button" className="rv-btn rv-btn--primario" disabled={leyendo} onClick={() => elegir.current?.click()}>{leyendo ? <><FileSpreadsheet size={16} aria-hidden /> Leyendo…</> : <><Upload size={16} aria-hidden /> Elegir el archivo</>}</button>
            <input ref={elegir} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Planilla de productos" onChange={e => { void leer(e.target.files?.[0]); e.target.value = '' }} />
          </li>
        </ol>
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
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
