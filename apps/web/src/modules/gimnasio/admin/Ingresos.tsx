// Ingresos del gimnasio: lo que entró por planes y clases sueltas, cuántos
// socios están al día, cuántos vencen esta semana y qué tan llenas van las
// clases, cada indicador comparado con el período anterior. Las cuentas están
// en ingresosDelPeriodo.ts (de dónde sale cada venta en la demo y con la API): con la API
// no se inventa nada, cada venta es un plan o un lugar que la API conoce.
//
// Los gráficos son de una sola serie y una sola tinta (el acento): barras
// finas por semana y filas con su barra por plan, por actividad y por día.
// Ningún número depende del color ni del hover: cada fila lo dice en texto.
//
// Con la API, el período que se mira y el que compara tienen que estar leídos:
// se le piden al origen (onPeriodo) y, mientras llegan, la pantalla lo dice.
import { useEffect, useMemo, useState } from 'react'
import { BellRing, HandCoins, Percent, UserCheck } from 'lucide-react'
import { DIAS_SEMANA, diaSemana, diasEntre, fechaCorta, maxFecha, minFecha, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { estadoPlanDe, rubroPorKey, type Inscripcion, type NegocioGym, type Socio } from '../datos'
import { LIMITE_DIAS, type Capacidades } from '../datos/origen'
import { useReloj } from '../datos/reloj'
import { Barras, Encabezado, Kpi, Nota, Segmentado } from '@/design-system/reservas/piezas'
import { ocupacionEntre, ventasEntre, ventasPorPlan } from './ingresosDelPeriodo'

type Periodo = 'mes' | 'anterior' | 'trimestre'
const PERIODOS: { id: Periodo; label: string }[] = [{ id: 'mes', label: 'Este mes' }, { id: 'anterior', label: 'Mes pasado' }, { id: 'trimestre', label: 'Últimos 3 meses' }]

/** El primer día del mes anterior al de `primero` (que es un día 1). */
const mesAnterior = (primero: string) => `${sumarDias(primero, -1).slice(0, 7)}-01`

// Las filas con barra (por plan, por actividad, por día): nombre, valor y una
// barra fina debajo, de mayor a menor. En columnas los nombres se cortaban.
const CSS = `
  .gii-filas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
  .gii-fila { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; align-items: baseline; font-size: 13.5px; }
  .gii-fila > span:first-child { color: var(--color-body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gii-fila > b { color: var(--color-text); font-weight: 600; }
  .gii-fila > b small { font-family: inherit; font-weight: 500; color: var(--color-muted); margin-left: 4px; }
  .gii-barra { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--color-surface-alt); overflow: hidden; }
  .gii-barra > i { display: block; height: 100%; border-radius: 4px; background: var(--color-primary); }
  .gii-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
  .gii-notas { display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px; }
  /* Mientras se lee el período, lo que se ve es parcial: se atenúa (sin parpadear si llega rápido). */
  .gii-cuerpo { transition: opacity 160ms ease; }
  .gii-cuerpo[aria-busy='true'] { opacity: 0.55; transition-delay: 200ms; }
  @media (max-width: 900px) { .gii-grid { grid-template-columns: minmax(0, 1fr); } }
  @media (prefers-reduced-motion: reduce) { .gii-cuerpo { transition: none; } }
`

/** Variación en % contra el valor anterior (solo se llama con `antes` > 0: sin anterior no se inventa un %). */
const variacion = (ahora: number, antes: number) => ((ahora - antes) / antes) * 100

interface P {
  negocio: NegocioGym
  inscripciones: Inscripcion[]
  socios: Socio[]
  /** Si las ventas de planes vienen con toda su historia (la demo) o solo con lo que la API devuelve hoy. */
  puede: Pick<Capacidades, 'historialDeVentas'>
  /** Desde qué día están leídas las inscripciones; null si están todas (la demo). */
  leidoDesde: ISO | null
  /** Pide que estén leídos esos días: el período que se mira y el que compara. */
  onPeriodo: (desde: ISO, hasta: ISO) => void
}

export default function Ingresos({ negocio, inscripciones, socios, puede, leidoDesde, onPeriodo }: P) {
  const r = rubroPorKey(negocio.rubro)
  // El día y la hora salen del reloj del origen: el fijo de la demo o el de verdad con la API.
  const { hoy, ahora } = useReloj()
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  // El período elegido y, para comparar, el anterior: el mes pasado para este mes, los tres
  // meses de antes para el trimestre. Si el período todavía corre, se compara el mismo tramo
  // (lo que va de noviembre contra el 1 al 14 de octubre, no contra octubre entero: a mitad
  // de mes, "Ingresos" daba una caída del 40 % que no existía).
  const { desde, hasta, desdeAnt, hastaAnt } = useMemo(() => {
    const primero = `${hoy.slice(0, 7)}-01`
    const finMes = (p: string) => sumarDias(`${sumarDias(p, 32).slice(0, 7)}-01`, -1)
    let d = primero, h = finMes(primero), dAnt = mesAnterior(primero)
    if (periodo === 'anterior') { d = mesAnterior(primero); h = finMes(d); dAnt = mesAnterior(d) }
    // Este mes y los dos anteriores (con -62 días desde el 1 se caía en el cuarto mes).
    if (periodo === 'trimestre') { d = mesAnterior(mesAnterior(primero)); dAnt = mesAnterior(mesAnterior(mesAnterior(d))) }
    const hAnt = sumarDias(d, -1)
    return { desde: d, hasta: h, desdeAnt: dAnt, hastaAnt: h <= hoy ? hAnt : minFecha(hAnt, sumarDias(dAnt, diasEntre(d, hoy))) }
  }, [periodo, hoy])
  /** "1 al 14 de octubre": con qué se compara, en las notas de los indicadores. */
  const comparado = rangoTxt(desdeAnt, hastaAnt)

  // Con la API, el período y el que compara tienen que estar leídos (la ventana de siempre es de cinco semanas).
  useEffect(() => { onPeriodo(desdeAnt, hasta) }, [desdeAnt, hasta, onPeriodo])
  const leyendo = leidoDesde !== null && leidoDesde > maxFecha(desdeAnt, sumarDias(hoy, -LIMITE_DIAS))

  const ventas = useMemo(() => ventasEntre(negocio, socios, inscripciones, desde, hasta), [negocio, socios, inscripciones, desde, hasta])
  const ventasAnt = useMemo(() => ventasEntre(negocio, socios, inscripciones, desdeAnt, hastaAnt), [negocio, socios, inscripciones, desdeAnt, hastaAnt])
  const total = ventas.reduce((s, v) => s + v.monto, 0)
  const totalAnt = ventasAnt.reduce((s, v) => s + v.monto, 0)
  const activos = socios.filter(s => ['vigente', 'por-vencer'].includes(estadoPlanDe(s, hoy))).length
  // Quiénes estaban al día cuando arrancó el período: desde su alta venían renovando, y su plan de ahora venció después de esa fecha.
  const activosAlInicio = socios.filter(s => s.planId && s.vence && s.vence >= desde && (s.alta ?? s.desde ?? '9999') <= desde).length
  const vencen = socios.filter(s => estadoPlanDe(s, hoy) === 'por-vencer').length
  // El primer día con historial: antes no hay nada que comparar (ver ocupacionEntre).
  const primerDia = useMemo(() => inscripciones.reduce((m, i) => (i.fecha < m ? i.fecha : m), hoy), [inscripciones, hoy])
  const ocupacion = useMemo(() => ocupacionEntre(negocio, inscripciones, desde, hasta, primerDia, hoy, ahora), [negocio, inscripciones, desde, hasta, primerDia, hoy, ahora])
  const ocupacionAnt = useMemo(() => ocupacionEntre(negocio, inscripciones, desdeAnt, hastaAnt, primerDia, hoy, ahora), [negocio, inscripciones, desdeAnt, hastaAnt, primerDia, hoy, ahora])

  // Las semanas del período hasta la de hoy: las que vienen todavía no vendieron nada y en cero parecían una caída.
  // Con la API, un plan que arranca más adelante en el período (una renovación) cuenta en su semana: hasta esa va.
  const semanas = useMemo(() => {
    const out: { rotulo: string; valor: number }[] = []
    const ultima = ventas.reduce<ISO>((m, v) => (v.fecha > m ? v.fecha : m), desde)
    const tope = maxFecha(hasta < hoy ? hasta : hoy, minFecha(ultima, hasta))
    let lunes = sumarDias(desde, -diaSemana(desde))
    while (lunes <= tope) {
      const fin = sumarDias(lunes, 7)
      out.push({ rotulo: fechaCorta(lunes).slice(4), valor: ventas.filter(v => v.fecha >= lunes && v.fecha < fin).reduce((s, v) => s + v.monto, 0) })
      lunes = fin
    }
    return out
  }, [ventas, desde, hasta, hoy])
  const porPlan = ventasPorPlan(negocio, ventas)
  const maxPlan = Math.max(1, ...porPlan.map(p => p.valor))
  const porActividad = negocio.actividades.map(a => { const k = ocupacion.porActividad.get(a.id); return { id: a.id, nombre: a.nombre, pct: k?.cupo ? Math.round((k.anotados / k.cupo) * 100) : 0, clases: negocio.clases.filter(c => c.actividadId === a.id).length } }).sort((a, b) => b.pct - a.pct)
  // Asistencia por día de la semana en el período: quién vino sobre quién tenía que venir. Para ver qué día se falta más.
  const porDia = useMemo(() => {
    const fin = hasta < hoy ? hasta : hoy
    const delPeriodo = inscripciones.filter(i => i.fecha >= desde && i.fecha <= fin && (i.estado === 'asistio' || i.estado === 'ausente'))
    return [0, 1, 2, 3, 4, 5, 6].filter(d => negocio.clases.some(c => c.dia === d)).map(d => {
      const del = delPeriodo.filter(i => diaSemana(i.fecha) === d)
      const vino = del.filter(i => i.estado === 'asistio').length
      return { id: d, nombre: DIAS_SEMANA[d], pct: del.length ? Math.round((vino / del.length) * 100) : 0, vino, total: del.length }
    })
  }, [inscripciones, negocio.clases, desde, hasta, hoy])

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado rotulo={`${fechaCorta(desde)} al ${fechaCorta(hasta)}`} titulo="Ingresos" bajada="Lo que entró por planes (el día en que arranca cada uno) y por clases sueltas, comparado con el período anterior. Los cobros se registran aparte."
        acciones={<Segmentado label="Período" valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />} />
      {(leyendo || !puede.historialDeVentas) && (
        <div className="gii-notas">
          {leyendo && <div role="status"><Nota tono="info">Leyendo las reservas de este período: en un momento se completan los números.</Nota></div>}
          {!puede.historialDeVentas && <Nota tono="info">Con el sistema de reservas, los planes que ya vencieron y se reemplazaron por otro todavía no se ven acá: el historial completo de ventas llega más adelante.</Nota>}
        </div>
      )}
      <div className="gii-cuerpo" aria-busy={leyendo || undefined}>
        <div className="rv-kpis">
          <Kpi i={0} label="Ingresos" valor={pesos(total)} Icon={HandCoins} delta={totalAnt > 0 ? { valor: variacion(total, totalAnt) } : undefined} nota={`${ventas.length} ${ventas.length === 1 ? 'venta' : 'ventas'} · ${totalAnt > 0 ? `vs. ${comparado}` : 'sin ventas en el período anterior'}`} />
          <Kpi i={1} label={`${r.socios} al día`} valor={String(activos)} Icon={UserCheck} tono="ok" delta={{ valor: activos - activosAlInicio, unidades: true }} nota={`de ${socios.length} · desde que arrancó el período`} />
          <Kpi i={2} label="Vencen en 7 días" valor={String(vencen)} Icon={BellRing} tono="aviso" nota={vencen ? 'para renovar esta semana' : 'nadie por ahora'} />
          <Kpi i={3} label="Ocupación" valor={ocupacion.total === null ? '—' : `${Math.round(ocupacion.total * 100)}%`} Icon={Percent}
            delta={ocupacion.total !== null && ocupacionAnt.total !== null ? { valor: Math.round((ocupacion.total - ocupacionAnt.total) * 100), unidades: true } : undefined}
            nota={ocupacion.total === null ? 'todavía no terminó ninguna clase del período' : ocupacionAnt.total !== null ? `puntos vs. ${comparado} · lugares tomados sobre el cupo` : `lugares tomados sobre el cupo · sin historial antes del ${fechaCorta(primerDia)}`} />
        </div>
        <div className="gii-grid">
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>Por semana</h2>
            <p className="rv-ayuda" style={{ marginBottom: 10 }}>Lo vendido semana por semana: un plan cuenta en la semana en que arranca. Tocá una columna para ver su monto.</p>
            <Barras datos={semanas} formato={pesos} label="Ingresos por semana" />
          </section>
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>Por plan</h2>
            <p className="rv-ayuda" style={{ marginBottom: 14 }}>Qué plan aporta más en el período.</p>
            {porPlan.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay planes con precio: cargalos en Planes y precios.</p> : (
              <ul className="gii-filas">
                {porPlan.map(p => (
                  <li key={p.id} className="gii-fila">
                    <span>{p.nombre}</span>
                    <b className="rv-num">{pesos(p.valor)}</b>
                    <span className="gii-barra" aria-hidden><i style={{ width: `${p.valor ? Math.max(2, Math.round((p.valor / maxPlan) * 100)) : 0}%` }} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>Ocupación por actividad</h2>
            <p className="rv-ayuda" style={{ marginBottom: 14 }}>Lugares tomados sobre el cupo, en las clases que ya terminaron. Lo que se llena pide más horarios.</p>
            {porActividad.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay clases en la grilla.</p> : (
              <ul className="gii-filas">
                {porActividad.map(a => (
                  <li key={a.id} className="gii-fila">
                    <span>{a.nombre}</span>
                    <b className="rv-num">{a.pct}%<small>{a.clases} {a.clases === 1 ? 'clase/sem' : 'clases/sem'}</small></b>
                    <span className="gii-barra" aria-hidden><i style={{ width: `${Math.max(a.pct ? 2 : 0, a.pct)}%` }} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>Asistencia por día</h2>
            <p className="rv-ayuda" style={{ marginBottom: 14 }}>Quién vino sobre quién tenía reservado, por día de la semana. Donde baja, conviene el recordatorio.</p>
            {porDia.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay clases en la grilla.</p> : (
              <ul className="gii-filas">
                {porDia.map(d => (
                  <li key={d.id} className="gii-fila">
                    <span>{d.nombre}</span>
                    <b className="rv-num">{d.total ? `${d.pct}%` : '—'}<small>{d.vino} de {d.total}</small></b>
                    <span className="gii-barra" aria-hidden><i style={{ width: `${Math.max(d.pct ? 2 : 0, d.pct)}%` }} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
