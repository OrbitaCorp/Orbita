// Ganancias → Métricas: los números de una persona (los propios, para quien atiende) o de todo el negocio, contra la
// misma cantidad de días del período anterior. El dueño elige a quién mirar y abajo compara al equipo en una tabla.
import { useState } from 'react'
import { CalendarCheck, Gauge, Receipt, Repeat2, UserX, Wallet } from 'lucide-react'
import { ColumnChart } from '@/design-system/components/Chart'
import { Kpi, Vacio } from '@/design-system/reservas/piezas'
import type { Recurso } from '@/modules/turnos/datos'
import type { Tramo } from '@/modules/turnos/horario'
import { Selector } from './configuracion/ui'
import { Barra } from './piezasPanel'
import { fechaCorta, type TurnoAgenda } from '../datos/agenda'
import { plata, rangoDe, type Periodo, type Persona } from '../datos/equipo'
import { metricasDe, rangoPrevio, variacion } from '../datos/metricas'

const CSS = `
  .tu-met-cols { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 16px; align-items: start; margin-top: 16px; }
  .tu-met-serv { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; font-size: 13.5px; padding: 9px 0; }
  .tu-met-serv b { font-weight: 500; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-met-serv > .tu-barra { grid-column: 1 / -1; }
  .tu-met-scroll { overflow-x: auto; }
  .tu-met-tabla { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 620px; }
  .tu-met-tabla th, .tu-met-tabla td { padding: 11px 12px; text-align: right; border-top: 1px solid var(--color-border); white-space: nowrap; }
  .tu-met-tabla thead th { border-top: none; font-size: 12px; font-weight: 500; color: var(--color-muted); }
  .tu-met-tabla th:first-child { text-align: left; padding-left: 0; font-weight: 500; color: var(--color-text); }
  .tu-met-tabla td:last-child, .tu-met-tabla th:last-child { padding-right: 0; }
  @media (max-width: 1000px) { .tu-met-cols { grid-template-columns: minmax(0, 1fr); } }
`
const pct = (n: number) => `${Math.round(n * 100)}%`
const TODOS = 'todos'

interface Props {
  propio: boolean
  periodo: Periodo
  personas: Persona[]
  recursos: Recurso[]
  turnosDelDia: (dia: number) => TurnoAgenda[]
  jornada: (recursoId: string, dia: number) => Tramo[]
  visitas: (clienteId: string) => number
}

export default function MetricasTurnos({ propio, periodo, personas, recursos, turnosDelDia, jornada, visitas }: Props) {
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

  return (
    <>
      <style>{CSS}</style>
      {!propio && conAgenda.length > 1 && (
        <Selector label="De quién" valor={elegida} onChange={setElegida} style={{ maxWidth: 280 }}
          opciones={[{ id: TODOS, label: 'Todo el negocio' }, ...conAgenda.map(p => ({ id: p.id, label: p.nombre }))]} />
      )}
      <div className="rv-kpis">
        <Kpi label="Facturado" valor={plata(m.facturado)} Icon={Wallet} delta={delta(m.facturado, antes?.facturado)} />
        <Kpi label="Turnos atendidos" valor={m.atendidos} Icon={CalendarCheck} delta={delta(m.atendidos, antes?.atendidos)} />
        <Kpi label="Promedio por turno" valor={m.atendidos ? plata(m.promedio) : '—'} Icon={Receipt} delta={delta(m.promedio, antes?.promedio)} />
        <Kpi label="Ocupación" valor={m.ocupacion === null ? '—' : pct(m.ocupacion)} Icon={Gauge} delta={puntos(m.ocupacion, antes?.ocupacion)} nota={m.ocupacion === null ? 'sin horario de atención en estos días' : undefined} />
        <Kpi label="Clientes que vuelven" valor={m.clientes ? pct(m.vuelven / m.clientes) : '—'} Icon={Repeat2} nota={m.clientes ? `${m.vuelven} de ${m.clientes} · ${m.nuevos} nuevo${m.nuevos === 1 ? '' : 's'}` : 'todavía sin clientes en el período'} />
        <Kpi label="Ausencias" valor={m.ausentes} Icon={UserX} delta={puntos(m.tasaAusencias, antes?.tasaAusencias, true)} nota={`${pct(m.tasaAusencias)} de los turnos · ${m.cancelados} cancelado${m.cancelados === 1 ? '' : 's'}`} />
      </div>

      {hayTurnos && (
        <div className="tu-met-cols">
          <section className="rv-card rv-card--pad" aria-label="Facturado por día">
            <h2 className="rv-h2">Facturado por día</h2>
            <p className="rv-ayuda" style={{ margin: '3px 0 14px' }}>{m.mejorDia ? <>El día que mejor rinde es el <b>{m.mejorDia.toLowerCase()}</b>.</> : 'Lo que valen los turnos atendidos cada día.'}</p>
            {m.dias.length > 1
              ? <ColumnChart values={m.dias.map(d => d.facturado)} labels={m.dias.map(d => fechaCorta(d.dia))} formatValue={plata} valueName="Facturado" maxLabels={7} />
              : <p className="rv-ayuda" style={{ margin: 0 }}>Elegí la semana o el mes para ver un día al lado del otro.</p>}
          </section>
          <section className="rv-card rv-card--pad" aria-label="Lo que más se pide">
            <h2 className="rv-h2" style={{ marginBottom: 6 }}>Lo que más {propio ? 'te piden' : 'se pide'}</h2>
            {masPedido ? m.servicios.slice(0, 6).map(s => (
              <div key={s.nombre} className="tu-met-serv">
                <b title={s.nombre}>{s.nombre}</b>
                <span className="rv-num">{s.cantidad} · {plata(s.total)}</span>
                <Barra valor={s.cantidad / masPedido.cantidad} label={`${s.nombre}: ${s.cantidad} turnos`} />
              </div>
            )) : <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay turnos atendidos en este período.</p>}
          </section>
        </div>
      )}

      {!propio && conAgenda.length > 1 && (
        <section className="rv-card rv-card--pad" style={{ marginTop: 16 }} aria-label="El equipo, lado a lado">
          <h2 className="rv-h2" style={{ marginBottom: 8 }}>El equipo, lado a lado</h2>
          <div className="tu-met-scroll">
            <table className="tu-met-tabla">
              <thead><tr>{['Persona', 'Atendidos', 'Facturado', 'Por turno', 'Ocupación', 'Vuelven', 'Ausencias'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>
                {conAgenda.map(p => {
                  const x = metricasDe({ ...datos, recursos: [p.recursoId!] }, rango)
                  return (
                    <tr key={p.id}>
                      <th scope="row">{p.nombre}</th>
                      <td className="rv-num">{x.atendidos}</td>
                      <td className="rv-num">{plata(x.facturado)}</td>
                      <td className="rv-num">{x.atendidos ? plata(x.promedio) : '—'}</td>
                      <td className="rv-num">{x.ocupacion === null ? '—' : pct(x.ocupacion)}</td>
                      <td className="rv-num">{x.clientes ? pct(x.vuelven / x.clientes) : '—'}</td>
                      <td className="rv-num">{pct(x.tasaAusencias)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  )
}
