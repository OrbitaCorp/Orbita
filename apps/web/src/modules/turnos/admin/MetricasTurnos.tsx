// Ganancias → Métricas: los números de una persona (los propios, para quien atiende) o de todo el negocio, contra la
// misma cantidad de días del período anterior. El dueño elige a quién mirar y abajo compara al equipo en una tabla.
import { useState, type ComponentProps } from 'react'
import { ColumnChart } from '@/design-system/components/Chart'
import { Kpi, Vacio } from '@/design-system/reservas/piezas'
import type { Recurso } from '@/modules/turnos/datos'
import type { Tramo } from '@/modules/turnos/horario'
import { Selector } from './configuracion/ui'
import { Barra } from './piezasPanel'
import type { FormaDe } from './formas'
import { fechaCorta, type TurnoAgenda } from '../datos/agenda'
import { plata, rangoDe, type Periodo, type Persona } from '../datos/equipo'
import { metricasDe, rangoPrevio, variacion } from '../datos/metricas'

const CSS = `
  .tu-met-cols { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 16px; align-items: start; margin-top: 16px; }
  .tu-met-serv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; font-size: 13.5px; padding: 9px 0; }
  .tu-met-serv b { font-weight: 500; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-met-serv > .tu-barra { grid-column: 1 / -1; }
  /* En la libreta, el gráfico va al pie, de lado a lado. */
  .tuf-hoja.tu-met-pie { grid-column: 1 / -1; border-left: none; border-top: 1px solid var(--color-border-strong); }
  .tu-met-scroll { overflow-x: auto; }
  .tu-met-tabla { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 620px; }
  .tu-met-tabla th, .tu-met-tabla td { padding: 11px 12px; text-align: right; border-top: 1px solid var(--color-border); white-space: nowrap; }
  .tu-met-tabla thead th { border-top: none; font-size: 12px; font-weight: 500; color: var(--color-muted); }
  .tu-met-tabla th:first-child { text-align: left; padding-left: 0; font-weight: 500; color: var(--color-text); }
  .tu-met-tabla td:last-child, .tu-met-tabla th:last-child { padding-right: 0; }
  @media (max-width: 1000px) { .tu-met-cols { grid-template-columns: minmax(0, 1fr); } }
  /* En el celular no hay que correr la tabla de costado: cada persona es un bloque, con sus números de a dos por fila. */
  @media (max-width: 768px) {
    .tu-met-tabla { display: block; min-width: 0; }
    .tu-met-tabla thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .tu-met-tabla tbody { display: block; }
    .tu-met-tabla tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; padding: 14px 0; border-top: 1px solid var(--color-border); }
    .tu-met-tabla tbody tr:first-child { border-top: none; padding-top: 6px; }
    .tu-met-tabla tbody th, .tu-met-tabla tbody td { padding: 0; border: none; }
    .tu-met-tabla tbody th { grid-column: 1 / -1; font-size: 14.5px; font-weight: 600; }
    .tu-met-tabla tbody td { display: flex; justify-content: space-between; gap: 8px; }
    .tu-met-tabla tbody td::before { content: attr(data-label); font-family: var(--font-sans, inherit); color: var(--color-muted); }
  }
`
const pct = (n: number) => `${Math.round(n * 100)}%`
const TODOS = 'todos'
const COLUMNAS = ['Atendidos', 'Facturado', 'Por turno', 'Ocupación', 'Vuelven', 'Ausencias']

interface Props {
  forma?: FormaDe<'ganancias'>
  propio: boolean
  periodo: Periodo
  personas: Persona[]
  recursos: Recurso[]
  turnosDelDia: (dia: number) => TurnoAgenda[]
  jornada: (recursoId: string, dia: number) => Tramo[]
  visitas: (clienteId: string) => number
}

export default function MetricasTurnos({ forma = 'renglones', propio, periodo, personas, recursos, turnosDelDia, jornada, visitas }: Props) {
  const conAgenda = personas.filter(p => p.recursoId)
  const [elegida, setElegida] = useState(TODOS)
  const quien = propio ? conAgenda[0] : conAgenda.find(p => p.id === elegida)
  const datos = { turnosDelDia, jornada, visitas, todas: recursos.map(r => r.id) }
  const rango = rangoDe(periodo)
  const deQuien = quien?.recursoId ? [quien.recursoId] : null
  if (propio && !quien) return <Vacio titulo="Todavía no tenés agenda" texto="Cuando el negocio te asigne una, acá vas a ver cuánto atendés, qué te piden más y cuántos clientes vuelven." />
  const m = metricasDe({ ...datos, recursos: deQuien }, rango)
  const previo = rangoPrevio(periodo)
  const antes = previo ? metricasDe({ ...datos, recursos: deQuien }, previo.rango) : null
  const delta = (ahora: number, a: number | undefined) => { const v = variacion(ahora, a); return v === undefined ? undefined : { valor: v, vs: previo?.vs } }
  // La ocupación y las ausencias ya son porcentajes: se comparan en puntos.
  const puntos = (ahora: number | null, a: number | null | undefined, invertir = false) =>
    ahora === null || a === null || a === undefined ? undefined : { valor: (ahora - a) * 100, unidades: true, sufijo: ' pts', invertir, vs: previo?.vs }
  const masPedido = m.servicios[0]
  const hayTurnos = m.atendidos + m.ausentes + m.cancelados > 0

  const libreta = forma === 'libreta'
  const numeros: { label: string; valor: string | number; delta?: ComponentProps<typeof Kpi>['delta']; nota?: string }[] = [
    { label: 'Facturado', valor: plata(m.facturado), delta: delta(m.facturado, antes?.facturado) },
    { label: 'Turnos atendidos', valor: m.atendidos, delta: delta(m.atendidos, antes?.atendidos) },
    { label: 'Promedio por turno', valor: m.atendidos ? plata(m.promedio) : '—', delta: delta(m.promedio, antes?.promedio) },
    { label: 'Ocupación', valor: m.ocupacion === null ? '—' : pct(m.ocupacion), delta: puntos(m.ocupacion, antes?.ocupacion) },
    { label: 'Clientes que vuelven', valor: m.clientes ? pct(m.vuelven / m.clientes) : '—', nota: m.clientes ? `${m.vuelven} de ${m.clientes}` : undefined },
    { label: 'Ausencias', valor: m.ausentes, delta: puntos(m.tasaAusencias, antes?.tasaAusencias, true) },
  ]
  const porDia = (
    <>
      <h2 className="rv-h2">Facturado por día</h2>
      <p className="rv-ayuda" style={{ margin: '3px 0 14px' }}>{m.mejorDia && `Tu mejor día: ${m.mejorDia.toLowerCase()}`}</p>
      {m.dias.length > 1
        ? <ColumnChart values={m.dias.map(d => d.facturado)} labels={m.dias.map(d => fechaCorta(d.dia))} formatValue={plata} valueName="Facturado" maxLabels={7} />
        : <p className="rv-ayuda" style={{ margin: 0 }}>Elegí la semana o el mes para ver un día al lado del otro.</p>}
    </>
  )
  const pedidos = masPedido ? m.servicios.slice(0, 6).map(s => (
    <div key={s.nombre} className="tu-met-serv">
      <b title={s.nombre}>{s.nombre}</b>
      <span className="rv-num">{s.cantidad} · {plata(s.total)}</span>
      <Barra valor={s.cantidad / masPedido.cantidad} label={`${s.nombre}: ${s.cantidad} turnos`} />
    </div>
  )) : <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay turnos atendidos en este período.</p>
  const tituloPedidos = `Lo que más ${propio ? 'te piden' : 'se pide'}`

  return (
    <div className={forma === 'tablero' ? 'tuf-tablero' : undefined}>
      <style>{CSS}</style>
      {!propio && conAgenda.length > 1 && (
        <Selector label="De quién" valor={elegida} onChange={setElegida} style={{ maxWidth: 280 }}
          opciones={[{ id: TODOS, label: 'Todo el negocio' }, ...conAgenda.map(p => ({ id: p.id, label: p.nombre }))]} />
      )}
      {libreta ? (
        <div className="tuf-libreta">
          <section className="tuf-hoja">
            <h2>Los números</h2>
            {numeros.map(n => (
              <div key={n.label} className="tuf-linea">
                <span className="tuf-crece" style={{ fontWeight: 400, color: 'var(--color-body)' }}>{n.label}</span>
                {n.nota && <span className="tuf-est rv-num">{n.nota}</span>}
                <b className="rv-num">{n.valor}</b>
              </div>
            ))}
          </section>
          <section className="tuf-hoja"><h2>{tituloPedidos}</h2>{pedidos}</section>
          {hayTurnos && <section className="tuf-hoja tu-met-pie" aria-label="Facturado por día">{porDia}</section>}
        </div>
      ) : <>
        <div className="rv-kpis">{numeros.map(n => <Kpi key={n.label} label={n.label} valor={n.valor} delta={n.delta} nota={n.nota} />)}</div>
        {hayTurnos && (
          <div className="tu-met-cols">
            <section className="rv-card rv-card--pad" aria-label="Facturado por día">{porDia}</section>
            <section className="rv-card rv-card--pad" aria-label={tituloPedidos}><h2 className="rv-h2" style={{ marginBottom: 6 }}>{tituloPedidos}</h2>{pedidos}</section>
          </div>
        )}
      </>}

      {!propio && conAgenda.length > 1 && (
        <section className={libreta ? 'tuf-pieza' : 'rv-card rv-card--pad'} style={{ marginTop: 16 }} aria-label="El equipo, lado a lado">
          <h2 className="rv-h2" style={{ marginBottom: 8 }}>El equipo, lado a lado</h2>
          <div className="tu-met-scroll">
            <table className="tu-met-tabla">
              <thead><tr>{['Persona', ...COLUMNAS].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {conAgenda.map(p => {
                  const x = metricasDe({ ...datos, recursos: [p.recursoId!] }, rango)
                  return (
                    <tr key={p.id}>
                      <th scope="row">{p.nombre}</th>
                      {[
                        x.atendidos, plata(x.facturado), x.atendidos ? plata(x.promedio) : '—', x.ocupacion === null ? '—' : pct(x.ocupacion),
                        x.clientes ? pct(x.vuelven / x.clientes) : '—', pct(x.tasaAusencias),
                      ].map((valor, i) => <td key={COLUMNAS[i]} data-label={COLUMNAS[i]} className="rv-num">{valor}</td>)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
