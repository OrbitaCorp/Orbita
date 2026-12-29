import { useState } from 'react'
import { Barras, Campo, Encabezado, Nota, Seccion, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Reporte } from '../datos/api'
import { stockEnTexto } from '../datos/medida'
import { nombreMedio, pesos } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import { useTraer } from './useTraer'

type Periodo = 'hoy' | 'semana' | 'mes' | 'otro'
const PERIODOS: { id: Periodo; label: string }[] = [{ id: 'hoy', label: 'Hoy' }, { id: 'semana', label: '7 días' }, { id: 'mes', label: 'Este mes' }, { id: 'otro', label: 'Elegir fechas' }]
export function fechasDe(p: Exclude<Periodo, 'otro'>, ahora = new Date()): { desde: string; hasta: string } {
  const hasta = diaDeHoy(ahora).fecha
  if (p === 'hoy') return { desde: hasta, hasta }
  if (p === 'mes') return { desde: `${hasta.slice(0, 8)}01`, hasta }
  const d = new Date(ahora)
  d.setDate(d.getDate() - 6)
  return { desde: diaDeHoy(d).fecha, hasta }
}
/** Los días del período, también los que no vendieron. Si son más de un mes, se juntan por mes. */
export function barrasDe(r: Pick<Reporte, 'desde' | 'hasta' | 'dias'>): { rotulo: string; valor: number }[] {
  const total = new Map(r.dias.map(d => [d.dia, d.total]))
  const dias: string[] = []
  for (let d = new Date(`${r.desde}T00:00:00Z`); d.toISOString().slice(0, 10) <= r.hasta && dias.length < 400; d.setUTCDate(d.getUTCDate() + 1)) dias.push(d.toISOString().slice(0, 10))
  if (dias.length <= 31) return dias.map(d => ({ rotulo: String(Number(d.slice(8))), valor: total.get(d) ?? 0 }))
  const meses = new Map<string, number>()
  for (const d of dias) meses.set(d.slice(0, 7), (meses.get(d.slice(0, 7)) ?? 0) + (total.get(d) ?? 0))
  return [...meses].map(([m, valor]) => ({ rotulo: new Date(`${m}-15T12:00:00Z`).toLocaleDateString('es-AR', { month: 'short' }), valor }))
}

const TOPE = 12

export default function Reportes() {
  const [periodo, setPeriodo] = useState<Periodo>('hoy')
  const [rango, setRango] = useState(() => fechasDe('semana'))
  const { desde, hasta } = periodo === 'otro' ? rango : fechasDe(periodo)
  const mal = !desde || !hasta ? 'Elegí las dos fechas.' : desde > hasta ? 'La primera fecha tiene que ser anterior a la segunda.' : null
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Reportes" />
      <div className="rv-pila">
        <Segmentado label="Período" valor={periodo} onChange={setPeriodo} lleno opciones={PERIODOS} />
        {periodo === 'otro' && <div className="pos-form">
          <Campo label="Desde" type="date" value={rango.desde} onChange={d => setRango(r => ({ ...r, desde: d }))} max={diaDeHoy().fecha} />
          <Campo label="Hasta" type="date" value={rango.hasta} onChange={h => setRango(r => ({ ...r, hasta: h }))} max={diaDeHoy().fecha} />
        </div>}
        {mal ? <Nota tono="aviso">{mal}</Nota> : <Resultado key={`${desde}:${hasta}`} desde={desde} hasta={hasta} />}
      </div>
    </div>
  )
}

function Resultado({ desde, hasta }: { desde: string; hasta: string }) {
  const { datos: r, error, recargar } = useTraer(() => posApi.reporte(desde, hasta), `${desde}:${hasta}`)
  if (error && !r) return <Vacio titulo="No pudimos armar el reporte" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!r) return <Cargando texto="Sumando las ventas…" forma="pagina" />
  return <VistaReporte r={r} />
}

export function VistaReporte({ r }: { r: Reporte }) {
  const [todos, setTodos] = useState(false)
  if (!r.ventas && !r.merma) return <Vacio titulo="Sin ventas en esas fechas" />
  const barras = barrasDe(r)
  const filas = (l: { nombre: string; total: number; ventas?: number }[]) => <dl className="pos-cuenta">{l.map(x => <div key={x.nombre}><dt>{x.nombre}{x.ventas !== undefined && <small className="rv-muted"> · {x.ventas} {x.ventas === 1 ? 'venta' : 'ventas'}</small>}</dt><dd className="pos-n">{pesos(x.total)}</dd></div>)}</dl>
  return (
    <>
      <section className="rv-card rv-card--pad">
        <dl className="pos-cifras">
          <div><dt>Vendido</dt><dd className="pos-n">{pesos(r.total)}</dd></div>
          <div><dt>Ventas</dt><dd className="pos-n">{r.ventas}</dd></div>
          <div><dt>Por venta</dt><dd className="pos-n">{pesos(r.promedio)}</dd></div>
          {r.ganancia !== null && <div><dt>Ganancia</dt><dd className="pos-n">{pesos(r.ganancia)}</dd></div>}
          {r.devuelto > 0 && <div><dt>Vuelto a stock en cambios</dt><dd className="pos-n">{pesos(r.devuelto)}</dd></div>}
          {r.merma > 0 && <div><dt>Merma, al costo</dt><dd className="pos-n">{pesos(r.merma)}</dd></div>}
        </dl>
        {r.sinCosto > 0 && <p className="rv-bajada" style={{ margin: '14px 0 0', fontSize: 13 }}>{r.ganancia === null ? 'Para ver la ganancia, cargá el costo de tus productos.' : `La ganancia no cuenta ${pesos(r.sinCosto)} de productos sin costo cargado.`}</p>}
      </section>
      {barras.length > 1 && r.total > 0 && <Seccion titulo="Cómo se fue vendiendo"><Barras datos={barras} formato={pesos} label="Vendido en cada día" /></Seccion>}
      {r.productos.length > 0 && (
        <Seccion titulo="Lo que más se vendió">
          <div className="rv-lista">
            {(todos ? r.productos : r.productos.slice(0, TOPE)).map((p, i) => (
              <div key={`${p.id}${p.nombre}${i}`} className="pos-fila"><b>{nombreCompleto(p)}</b><small>{[p.unidad ? stockEnTexto(p.cantidad, p.unidad) : `${p.cantidad} ${p.cantidad === 1 ? 'unidad' : 'unidades'}`, p.categoria].filter(Boolean).join(' · ')}</small>
                <span className="pos-der"><span className="pos-n">{pesos(p.total)}</span>{p.ganancia !== null && <small className="pos-n">Ganás {pesos(p.ganancia)}</small>}</span></div>
            ))}
          </div>
          {r.productos.length > TOPE && <button type="button" className="rv-btn rv-btn--sm" style={{ marginTop: 12 }} onClick={() => setTodos(t => !t)}>{todos ? 'Ver menos' : `Ver los ${r.productos.length}`}</button>}
        </Seccion>
      )}
      {r.categorias.length > 1 && <Seccion titulo="Por categoría">{filas(r.categorias)}</Seccion>}
      {r.medios.length > 0 && <Seccion titulo="Cómo pagaron">{filas(r.medios.map(m => ({ nombre: nombreMedio(m.metodo), total: m.monto })))}</Seccion>}
      {r.vendedores.length > 1 && <Seccion titulo="Quién vendió">{filas(r.vendedores)}</Seccion>}
    </>
  )
}
