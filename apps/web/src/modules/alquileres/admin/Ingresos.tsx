// Ingresos (canchas y salones): cuánto entró, cuántas reservas, qué tan ocupado
// está el negocio y qué falta cobrar, en el período elegido y contra el
// período anterior. Dos series con un solo color (el acento del sistema): por
// semana y por cancha o bloque; una tercera según el modo (las franjas más
// reservadas en canchas, los paquetes en el salón); y la lista de lo que falta
// cobrar, que abre cada reserva para registrar el pago. Las variaciones se
// miden contra el período anterior del mismo largo; sin datos previos no se
// inventa un porcentaje.
//
// La estadía tiene su propia pantalla, Estadisticas.tsx, que reusa de acá los
// períodos y "Por cobrar".
//
// Sin useMemo: son cuentas chicas y react-compiler ya memoiza el componente;
// a mano no se podía, porque las listas se arman en cada render.
import { useState, type CSSProperties } from 'react'
import { DIAS_CORTOS, DIAS_SEMANA, diaSemana, diasEntre, fechaCorta, hhmm, moverMes, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Barras } from '@/design-system/reservas/piezas'
import { HOY, bloquesDe, cadaUna, clientePorId, cuenta, fechaDeReserva, pagadoDe, palabrasDe, tituloEvento, unidadPorId, unidadesDe, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { CSS_RESUMEN, Opciones, Parte, Titular, cuantoMas } from './resumen'

export type Periodo = 'mes' | 'anterior' | 'trimestre'
export const PERIODOS: { id: Periodo; label: string }[] = [{ id: 'mes', label: 'Este mes' }, { id: 'anterior', label: 'Mes pasado' }, { id: 'trimestre', label: 'Últimos 3 meses' }]
export const VS: Record<Periodo, string> = { mes: 'el mes pasado', anterior: 'el mes anterior', trimestre: 'los 3 meses anteriores' }

/** Primer y último día del período, contando desde el mes de HOY. Los tres meses son este y los dos anteriores. */
export function periodoDe(p: Periodo): [ISO, ISO] {
  const primero = moverMes(HOY, 0)
  const finDeMes = sumarDias(moverMes(HOY, 1), -1)
  if (p === 'mes') return [primero, finDeMes]
  if (p === 'anterior') return [moverMes(HOY, -1), sumarDias(primero, -1)]
  return [moverMes(HOY, -2), finDeMes]
}

/** El período de antes, del mismo largo: contra ese se mide la variación. */
export function periodoAnterior(p: Periodo): [ISO, ISO] {
  if (p === 'mes') return [moverMes(HOY, -1), sumarDias(moverMes(HOY, 0), -1)]
  if (p === 'anterior') return [moverMes(HOY, -2), sumarDias(moverMes(HOY, -1), -1)]
  return [moverMes(HOY, -5), sumarDias(moverMes(HOY, -2), -1)]
}

/** Variación en %, o null si antes no hubo nada: no se inventa un porcentaje contra cero. */
export const variacion = (ahora: number, antes: number) => (antes > 0 ? ((ahora - antes) / antes) * 100 : null)

/** Lo que falta cobrar, de cualquier fecha: señas que no entraron y saldos de reservas ya realizadas. */
export function porCobrarDe(reservas: Reserva[]) {
  const senas = reservas.filter(r => r.estado === 'pendiente' && fechaDeReserva(r) >= HOY).map(r => ({ r, que: 'Seña', monto: Math.max(0, r.sena - pagadoDe(r)) }))
  const saldos = reservas.filter(r => r.estado === 'confirmada' && pagadoDe(r) < r.total && fechaDeReserva(r) < HOY).map(r => ({ r, que: 'Saldo', monto: r.total - pagadoDe(r) }))
  return {
    lista: [...senas, ...saldos].sort((a, b) => fechaDeReserva(a.r).localeCompare(fechaDeReserva(b.r))),
    totalSenas: senas.reduce((s, x) => s + x.monto, 0),
    totalSaldos: saldos.reduce((s, x) => s + x.monto, 0),
  }
}

interface DeLista { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; onAbrirReserva: (id: string) => void }

/** La lista de lo que falta cobrar: cada fila abre su reserva para registrar el pago. */
export function PorCobrar({ negocio, reservas, clientes, onAbrirReserva }: DeLista) {
  const { lista, totalSenas, totalSaldos } = porCobrarDe(reservas)
  const nombre = (r: Reserva) => clientePorId(r.clienteId, clientes)?.nombre ?? '—'
  const donde = (r: Reserva) => unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
  const cuando = (r: Reserva) => (r.entrada && r.salida ? rangoTxt(r.entrada, r.salida) : `${fechaCorta(r.fecha ?? HOY)} ${hhmm(r.inicio ?? 0)}`)
  if (!lista.length) return <section><h2>No te deben nada</h2></section>
  return (
    <section>
      <h2>Te falta cobrar {pesos(totalSenas + totalSaldos)}</h2>
      <ul className="res-lista">
        {lista.slice(0, 8).map(({ r, que, monto }) => (
          <li key={`${que}-${r.id}`}><button type="button" className="ing-debe" onClick={() => onAbrirReserva(r.id)}><span><b>{negocio.tipo === 'bloque' ? tituloEvento(r.evento) : nombre(r)}</b><small>{que} de {donde(r)}, {cuando(r)}</small></span><strong>{pesos(monto)}</strong></button></li>
        ))}
      </ul>
      {lista.length > 8 && <p className="res-sub" style={{ margin: '10px 0 0' }}>Y {lista.length - 8} más, en la agenda.</p>}
    </section>
  )
}

function resumir(n: NegocioAlquiler, reservas: Reserva[], desde: ISO, hasta: ISO) {
  const enPeriodo = reservas.filter(r => { const f = fechaDeReserva(r); return f >= desde && f <= hasta })
  const cobradas = enPeriodo.filter(r => r.estado === 'confirmada' || r.estado === 'completada')
  return { cobradas, facturado: cobradas.reduce((s, r) => s + r.total, 0), ocupacion: calcularOcupacion(n, cobradas, desde, hasta) }
}

export default function Ingresos({ negocio, reservas, clientes, onAbrirReserva }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; onAbrirReserva: (id: string) => void }) {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [desde, hasta] = periodoDe(periodo)
  const [desdeAntes, hastaAntes] = periodoAnterior(periodo)
  const ahora = resumir(negocio, reservas, desde, hasta)
  const antes = resumir(negocio, reservas, desdeAntes, hastaAntes)
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const unSalon = tipo === 'bloque' && negocio.salones.length === 1

  // Por semana: las semanas del período, con el lunes como rótulo.
  const semanas: { rotulo: string; valor: number }[] = []
  for (let lunes = sumarDias(desde, -diaSemana(desde)); lunes <= hasta; lunes = sumarDias(lunes, 7)) {
    const fin = sumarDias(lunes, 7)
    semanas.push({ rotulo: fechaCorta(lunes).slice(4), valor: ahora.cobradas.filter(r => fechaDeReserva(r) >= lunes && fechaDeReserva(r) < fin).reduce((s, r) => s + r.total, 0) })
  }
  const suma = (lista: Reserva[]) => lista.reduce((s, r) => s + r.total, 0)
  // Con un solo salón, por bloque (tarde, noche…) con los nombres que salen de su configuración; con varios, por salón.
  const porParte = unSalon
    ? bloquesDe(negocio, negocio.salones[0]).map(b => ({ rotulo: b.nombre, valor: suma(ahora.cobradas.filter(r => r.bloqueId === b.id)) }))
    : unidadesDe(negocio).map(u => ({ rotulo: u.nombre, valor: suma(ahora.cobradas.filter(r => r.unidadId === u.id)) }))
  // Los paquetes de cada salón; con varios, el rótulo lleva el salón ("Jardín · 30").
  const paquetes = tipo === 'bloque' ? negocio.salones.flatMap(s => s.paquetes.map(p => ({ rotulo: unSalon ? p.nombre : `${s.nombre.split(' ').pop()} · ${p.hastaInvitados}`, valor: ahora.cobradas.filter(r => r.paqueteId === p.id).length }))) : []
  const cambio = variacion(ahora.facturado, antes.facturado)
  const titular = !ahora.cobradas.length ? 'Todavía no hay reservas en estas fechas' : cambio === null ? `Facturaste ${pesos(ahora.facturado)}` : Math.abs(cambio) < 3 ? 'Venís igual que antes' : cambio > 0 ? 'Venís mejor que antes' : 'Venís más flojo que antes'
  const mayorParte = Math.max(1, ...porParte.map(x => x.valor))
  const masPaquetes = Math.max(1, ...paquetes.map(x => x.valor))
  const pizarra = tipo === 'cancha' ? cuandoSeLlena(negocio, ahora.cobradas, desde, hasta) : null

  return (
    <div className="rv-pagina res"><style>{CSS_RESUMEN + CSS_INGRESOS}</style>
      <Titular bajada={ahora.cobradas.length > 0 && <>{!titular.startsWith('Facturaste') && <>Facturaste <b>{pesos(ahora.facturado)}</b>{cambio !== null && Math.abs(cambio) >= 3 && <>, {cuantoMas(cambio)} que {VS[periodo]}</>}. </>}{cuenta(ahora.cobradas.length, tipo === 'bloque' ? 'evento' : 'reserva', tipo === 'bloque' ? 'eventos' : 'reservas')}, con {Math.round(ahora.ocupacion * 100)}% {tipo === 'bloque' ? 'de los turnos ocupados' : 'de las horas ocupadas'} hasta hoy.</>}>{titular}</Titular>
      <Opciones label="Período" valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />

      {pizarra && ahora.cobradas.length > 0 && (
        <section className="piz" aria-label="Cuándo se llena">
          <h2>Cuándo se llena</h2>
          <p>{pizarra.flojo ? <>Lo que más queda vacío: <b>{pizarra.flojo}</b>. Ahí conviene un precio más bajo.</> : 'Está parejo toda la semana.'}</p>
          <div className="piz-grilla" style={{ '--dias': pizarra.dias.length } as CSSProperties} role="table" aria-label="Qué parte de las horas se ocupó, por día y horario">
            <div role="row"><span role="columnheader" />{pizarra.dias.map(d => <span key={d} role="columnheader">{DIAS_CORTOS[d]}</span>)}</div>
            {pizarra.filas.map(f => <div key={f.desde} role="row"><span role="rowheader">{f.desde / 60} a {f.hasta / 60}</span>{f.partes.map((x, i) => <span key={i} role="cell" data-fuerte={x >= 0.55} style={{ '--lleno': `${Math.round(x * 100)}%` } as CSSProperties}>{Math.round(x * 100)}%</span>)}</div>)}
          </div>
        </section>
      )}

      <div className="res-dos">
        <section>
          <h2>Cuánto dejó {unSalon ? 'cada turno' : cadaUna(palabras)}</h2>
          <ul className="res-lista">{porParte.map((x, i) => <Parte key={x.rotulo} dibujo={unSalon ? undefined : <Llavero i={i} sigla={siglaDeUnidad(x.rotulo)} size={38} />} nombre={x.rotulo} valor={pesos(x.valor)} parte={x.valor / mayorParte} />)}</ul>
        </section>
        <section>
          <h2>Semana por semana</h2>
          <div className="res-lista" style={{ padding: '16px 14px 12px' }}><Barras datos={semanas} formato={pesos} label="Facturado por semana" /></div>
        </section>
        {tipo === 'bloque' && paquetes.length > 0 && (
          <section><h2>Qué paquete eligen</h2><ul className="res-lista">{paquetes.map(x => <Parte key={x.rotulo} nombre={x.rotulo} valor={x.valor} parte={x.valor / masPaquetes} />)}</ul></section>
        )}
      </div>
      <PorCobrar negocio={negocio} reservas={reservas} clientes={clientes} onAbrirReserva={onAbrirReserva} />
    </div>
  )
}

const CSS_INGRESOS = `
  .piz { max-width: 760px; border-radius: 22px; background: #12275A; color: #FFFFFF; padding: 20px 16px; }
  .res .piz h2 { margin: 0 0 4px; color: #FFFFFF; font-size: 24px; }
  .piz p { margin: 0 0 14px; font-size: 15px; line-height: 1.4; color: #DCE6FB; } .piz p b { color: #FFFFFF; }
  .piz-grilla { display: grid; gap: 4px; }
  .piz-grilla > div { display: grid; grid-template-columns: 54px repeat(var(--dias, 7), minmax(0, 1fr)); gap: 4px; }
  .piz-grilla span { display: grid; place-items: center; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .piz-grilla :is([role='columnheader'], [role='rowheader']) { color: #C9D8F7; } .piz-grilla [role='rowheader'] { justify-content: start; font-size: 13px; }
  .piz-grilla [role='cell'] { height: 44px; border-radius: 8px; background: color-mix(in srgb, #9FE9C6 var(--lleno), #0B1A40); color: #FFFFFF; }
  .piz-grilla [role='cell'][data-fuerte='true'] { color: #06301F; }
  @media (min-width: 700px) { .piz { padding: 26px; } .piz-grilla > div { grid-template-columns: 74px repeat(var(--dias, 7), minmax(0, 1fr)); } .piz-grilla span { font-size: 14px; } }
`

/**
 * Qué parte de las horas abiertas se ocupó, por día de la semana y franja de tres horas, hasta hoy. `flojo`: las franjas
 * más vacías en palabras ("lunes a jueves de 9 a 12"), si de verdad están vacías al lado del resto.
 */
export function cuandoSeLlena(n: NegocioAlquiler, cobradas: Reserva[], desde: ISO, hasta: ISO) {
  const fin = hasta < HOY ? hasta : HOY
  const fechas = Array.from({ length: Math.max(0, diasEntre(desde, fin) + 1) }, (_, i) => sumarDias(desde, i))
  const dias = [...n.apertura.dias].sort((a, b) => a - b)
  const filas: { desde: number; hasta: number; partes: number[] }[] = []
  for (let h = n.apertura.desde; h < n.apertura.hasta; h += 180) {
    const z = Math.min(h + 180, n.apertura.hasta)
    filas.push({ desde: h, hasta: z, partes: dias.map(d => {
      const abiertos = fechas.filter(f => diaSemana(f) === d).length * (z - h) * n.unidades.length
      const usados = cobradas.filter(r => r.fecha && r.fecha <= fin && diaSemana(r.fecha) === d).reduce((s, r) => s + Math.max(0, Math.min(r.fin ?? 0, z) - Math.max(r.inicio ?? 0, h)), 0)
      return abiertos ? Math.min(1, usados / abiertos) : 0
    }) })
  }
  const media = filas.reduce((s, f) => s + f.partes.reduce((a, x) => a + x, 0), 0) / Math.max(1, filas.length * dias.length)
  const proms = filas.map(f => f.partes.reduce((a, x) => a + x, 0) / Math.max(1, dias.length))
  const k = proms.indexOf(Math.min(...proms))
  const peor = filas[k] && { f: filas[k], prom: proms[k] }
  if (!peor || fechas.length < 7 || peor.prom > media * 0.7) return { dias, filas, flojo: '' }
  // En esa franja, los días que están por debajo de lo normal; si son todos, "todos los días".
  const vacios = dias.filter((_, i) => peor.f.partes[i] <= media * 0.7)
  // Las franjas de al lado que están igual de vacías se dicen juntas: "de 9 a 15".
  let a = k, z = k
  while (a > 0 && proms[a - 1] <= peor.prom + 0.05) a--
  while (z < filas.length - 1 && proms[z + 1] <= peor.prom + 0.05) z++
  const seguidos = vacios.length > 2 && vacios.every((d, i) => i === 0 || d === vacios[i - 1] + 1)
  const nombre = (d: number) => DIAS_SEMANA[d].toLowerCase()
  const cuando = vacios.length === dias.length ? 'todos los días' : seguidos ? `${nombre(vacios[0])} a ${nombre(vacios[vacios.length - 1])}` : vacios.map(nombre).join(', ').replace(/, ([^,]*)$/, ' y $1')
  return { dias, filas, flojo: `${cuando}, de ${filas[a].desde / 60} a ${filas[z].hasta / 60}` }
}

/** Qué parte de lo disponible se reservó: horas o bloques, según el modo. Solo mira hasta hoy. (La estadía hace su cuenta en datos/estadisticas.ts.) */
function calcularOcupacion(n: NegocioAlquiler, cobradas: Reserva[], desde: ISO, hasta: ISO): number {
  const fin = hasta < HOY ? hasta : HOY
  const dias = Math.max(0, diasEntre(desde, fin) + 1)
  if (!dias) return 0
  const abiertos = Array.from({ length: dias }, (_, i) => sumarDias(desde, i)).filter(f => n.apertura.dias.includes(diaSemana(f))).length
  if (n.tipo === 'bloque') {
    const disponibles = abiertos * n.salones.reduce((s, x) => s + bloquesDe(n, x).length, 0)
    return disponibles ? Math.min(1, cobradas.filter(r => (r.fecha ?? '') <= fin).length / disponibles) : 0
  }
  const horasDisponibles = (abiertos * (n.apertura.hasta - n.apertura.desde) * n.unidades.length) / 60
  const horasReservadas = cobradas.filter(r => (r.fecha ?? '') <= fin).reduce((s, r) => s + ((r.fin ?? 0) - (r.inicio ?? 0)) / 60, 0)
  return horasDisponibles ? Math.min(1, horasReservadas / horasDisponibles) : 0
}
