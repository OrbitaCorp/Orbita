// Lo que cuesta tener abierto: alquiler, luz, sueldos. La mercadería va en Compras.
import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Encabezado, FilaSwitch, Modal, Nota, Seccion, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Gasto, type Gastos as DatosGastos } from '../datos/api'
import { nuevoId } from '../datos/motor'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { diaDeHoy } from '../datos/promos'
import { Importe } from './Importe'
import { dia, useGuardar } from './Mercaderia'
import { fechasDe } from './Reportes'
import { Partes, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

type Periodo = 'mes' | 'anterior' | 'otro'
const PERIODOS: { id: Periodo; label: string }[] = [{ id: 'mes', label: 'Este mes' }, { id: 'anterior', label: 'Mes pasado' }, { id: 'otro', label: 'Elegir fechas' }]
export const CATEGORIAS_GASTO = ['Alquiler', 'Luz', 'Sueldos', 'Internet y teléfono', 'Impuestos', 'Limpieza', 'Flete', 'Arreglos'] as const

/** El mes anterior entero, del 1 al último día. */
export function mesPasado(hoy = diaDeHoy().fecha): { desde: string; hasta: string } {
  const [a, m] = hoy.split('-').map(Number)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  return { desde: iso(new Date(Date.UTC(a, m - 2, 1))), hasta: iso(new Date(Date.UTC(a, m - 1, 0))) }
}

export default function Gastos() {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [rango, setRango] = useState(() => fechasDe('mes'))
  const { desde, hasta } = periodo === 'mes' ? fechasDe('mes') : periodo === 'anterior' ? mesPasado() : rango
  const mal = !desde || !hasta ? 'Elegí las dos fechas.' : desde > hasta ? 'La primera fecha tiene que ser anterior a la segunda.' : null
  const { datos, error, recargar } = useTraer<DatosGastos | null>(() => (mal ? Promise.resolve(null) : posApi.gastos(desde, hasta)), `${desde}:${hasta}`)
  const [ventana, setVentana] = useState<Gasto | 'nuevo' | null>(null)
  const listo = () => { setVentana(null); recargar() }
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Gastos" bajada="Lo que cuesta tener abierto. Lo que comprás para vender va en Compras." acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('nuevo')}><Plus size={16} aria-hidden /> Anotar un gasto</button>} />
      <div className="rv-pila">
        <div className="pos-periodo"><Segmentado label="Período" valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />
          {periodo === 'otro' && <><Campo label="Desde" type="date" value={rango.desde} onChange={d => setRango(r => ({ ...r, desde: d }))} max={diaDeHoy().fecha} /><Campo label="Hasta" type="date" value={rango.hasta} onChange={h => setRango(r => ({ ...r, hasta: h }))} max={diaDeHoy().fecha} /></>}
        </div>
        {mal ? <Nota tono="aviso">{mal}</Nota> : error && !datos ? <Vacio titulo="No pudimos traer los gastos" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
          : !datos ? <Cargando texto="Sumando los gastos…" /> : <VistaGastos datos={datos} onAbrir={setVentana} />}
      </div>
      {ventana && <FormGasto gasto={ventana === 'nuevo' ? undefined : ventana} usadas={datos?.porCategoria.map(c => c.nombre) ?? []} onCerrar={() => setVentana(null)} onListo={listo} />}
    </div>
  )
}

export function VistaGastos({ datos, onAbrir }: { datos: DatosGastos; onAbrir: (g: Gasto) => void }) {
  if (!datos.gastos.length) return <Vacio titulo="Sin gastos en esas fechas" texto="Anotá el alquiler, la luz o los sueldos. Se restan de la ganancia en Reportes, para ver cuánto te queda de verdad." />
  return (
    <div className="pos-dos-cols">
      <section className="rv-card pos-caja-lista">
        <Tabla label="Gastos" filas={datos.gastos} clave={g => g.id} onAbrir={onAbrir} bajo={g => dia(g.fecha)} columnas={[
          { titulo: 'Gasto', de: g => <><b>{g.categoria}</b>{g.detalle && <small>{g.detalle}</small>}</> },
          { titulo: 'Fecha', de: g => dia(g.fecha) },
          { titulo: 'Quién lo anotó', de: g => g.quien ?? '—' },
          { titulo: 'Importe', de: g => <b>{pesos(g.monto)}</b>, der: true, movil: 'lado' },
        ]} />
      </section>
      <Seccion titulo="En qué se fue">
        <div className="pos-pila">
          <dl className="pos-cifras"><div><dt>En total</dt><dd className="pos-n pos-cifra-grande">{pesos(datos.total)}</dd></div></dl>
          <Partes partes={datos.porCategoria} formato={pesos} />
        </div>
      </Seccion>
    </div>
  )
}

export function FormGasto({ gasto: g, usadas, onCerrar, onListo }: { gasto?: Gasto; usadas: string[]; onCerrar: () => void; onListo: () => void }) {
  const { base, hacer, avisar } = usePos()
  const [monto, setMonto] = useState(g ? paraCampo(g.monto) : '')
  const campo = useRef<HTMLInputElement>(null)
  const [categoria, setCategoria] = useState(g?.categoria ?? '')
  const [detalle, setDetalle] = useState(g?.detalle ?? '')
  const [fecha, setFecha] = useState(g?.fecha ?? diaDeHoy().fecha)
  const [delCajon, setDelCajon] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const { guardando, error, setError, guardar } = useGuardar()
  const sugeridas = [...new Set([...usadas, ...CATEGORIAS_GASTO])].slice(0, 10)
  const enviar = async () => {
    const m = leerImporte(monto)
    if (!m || !categoria.trim()) { setError(!m ? 'Poné cuánto fue.' : 'Elegí o escribí en qué se gastó.'); return }
    if (!(await guardar(() => posApi.guardarGasto(g?.id ?? null, { fecha: fecha || diaDeHoy().fecha, categoria: categoria.trim(), detalle: detalle.trim() || null, monto: m })))) return
    // Primero el gasto: si no se pudo guardar, del cajón no salió nada.
    if (delCajon && base.caja) await hacer({ tipo: 'movimiento', id: nuevoId(), cajaId: base.caja.id, clase: 'RETIRO', monto: m, concepto: [categoria.trim(), detalle.trim()].filter(Boolean).join(': ').slice(0, 120) })
    avisar(g ? 'Gasto guardado' : 'Gasto anotado', `${categoria.trim()}, ${pesos(m)}.`)
    onListo()
  }
  return (
    <Modal titulo={g ? 'Editar gasto' : 'Anotar un gasto'} onCerrar={onCerrar} onEnviar={() => void enviar()} foco={campo} ancho={480} pie={<>
      {g && (borrar ? <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" disabled={guardando} onClick={() => void guardar(() => posApi.borrarGasto(g.id)).then(ok => { if (ok) { avisar('Gasto borrado'); onListo() } })}>Sí, borrarlo</button>
        : <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>)}
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
    </>}>
      <div className="pos-pila">
        <Importe ref={campo} label="Cuánto fue" value={monto} onChange={v => { setMonto(v); setError('') }} placeholder="0" />
        <Campo label="En qué" value={categoria} onChange={v => { setCategoria(v); setError('') }} maxLength={40} autoComplete="off" />
        <div className="pos-rubros" role="group" aria-label="Gastos comunes">{sugeridas.map(c => <button key={c} type="button" className="rv-chip" aria-pressed={categoria === c} onClick={() => { setCategoria(c); setError('') }}>{c}</button>)}</div>
        <div className="pos-form">
          <Campo label="Detalle (opcional)" value={detalle} onChange={setDetalle} maxLength={120} autoComplete="off" />
          <Campo label="Fecha" type="date" value={fecha} onChange={setFecha} max={diaDeHoy().fecha} />
        </div>
        {!g && base.caja && <FilaSwitch titulo="Salió del cajón" ayuda="Lo resta también del efectivo de la caja abierta." on={delCajon} onChange={setDelCajon} />}
        {g && borrar && <p className="rv-bajada" style={{ margin: 0 }}>Si salió del cajón, lo anotado en la caja queda como está.</p>}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
