// Estadísticas de la estadía: qué tan ocupadas estuvieron las propiedades,
// cuánto entró y por dónde (directo, el sitio propio, Airbnb), a qué precio
// por noche, y qué falta cobrar. Es la pantalla que en canchas y salones se
// llama Ingresos.
//
// Las cuentas están en datos/estadisticas.ts (una función pura con sus tests);
// acá solo se muestran. Lo que hay que saber para leerla:
//
// - Todo se mide por noches, del inicio del período hasta hoy, y la plata de
//   cada estadía se reparte entre sus noches. Lo ya reservado para el resto
//   del período va aparte.
// - Un período que no terminó se compara contra los mismos días del anterior:
//   medio mes contra un mes entero daría siempre en baja.
// - Lo de Airbnb sale de dos lados: las noches, del calendario conectado; la
//   plata y el huésped, de las ganancias importadas (Ganancias de Airbnb). Si hay
//   noches del calendario sin su plata, se dice cuántas.
// - Pesos y otras monedas no se suman.
//
// Sin useMemo: son cuentas chicas y react-compiler ya memoiza el componente.
import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { DIAS_CORTOS, DIAS_SEMANA, diaSemana, diasEntre, rangoTxt, sumarDias } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Nota } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, cuenta, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { estadisticasDeEstadia, nochesConGente } from '../datos/estadisticas'
import { Llavero, colorDeLlave } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { CSS_RESUMEN, Opciones, Parte, Titular, cuantoMas } from './resumen'
import { PERIODOS, PorCobrar, VS, periodoAnterior, periodoDe, variacion, type Periodo } from './Ingresos'

/** Contra qué se compara un período que todavía no terminó. */
const VS_HASTA_HOY: Record<Periodo, string> = { mes: 'los mismos días del mes pasado', anterior: VS.anterior, trimestre: 'los mismos días de los 3 meses anteriores' }

const numero = (n: number, decimales = 1) => n.toLocaleString('es-AR', { maximumFractionDigits: decimales })
/** Un monto en una moneda que no es el peso: "USD 1.240". */
const enMoneda = (moneda: string, monto: number) => `${moneda} ${numero(monto, 2)}`

/** El día o los dos días de la semana con menos gente, si se nota la diferencia; "" si todos andan parecido. */
export function diasFlojos(noches: { fecha: string; ocupadas: string[] }[], total: number): string {
  if (!total || noches.length < 14) return ''
  const dias = Array.from({ length: 7 }, (_, d) => { const l = noches.filter(x => diaSemana(x.fecha) === d); return { d, parte: l.reduce((s, x) => s + x.ocupadas.length, 0) / Math.max(1, l.length * total) } }).sort((a, b) => a.parte - b.parte)
  if (dias[6].parte - dias[0].parte < 0.25) return ''
  const plural = (d: number) => { const t = DIAS_SEMANA[d].toLowerCase(); return t.endsWith('s') ? t : `${t}s` }
  return (dias[1].parte - dias[0].parte < 0.1 ? dias.slice(0, 2).sort((a, b) => a.d - b.d) : dias.slice(0, 1)).map(x => plural(x.d)).join(' y ')
}

const CSS = `
  /* La fachada: una ventana por noche, un vidrio por propiedad. Prendido, hubo gente. */
  .fac { border-radius: 22px; background: #12275A; color: #FFFFFF; padding: 20px 18px 16px; max-width: 760px; }
  .fac-cab { display: flex; align-items: flex-end; gap: 14px; margin-bottom: 16px; }
  .fac-cab b { font-size: 46px; line-height: 0.9; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; }
  .fac-cab b small { display: block; margin-top: 6px; font-size: 14px; line-height: 1; font-weight: 600; letter-spacing: 0; color: #C9D8F7; }
  .fac-cab p { margin: 0; font-size: 15px; line-height: 1.4; color: #DCE6FB; text-wrap: balance; }
  .fac-ventanas { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .fac-ventanas[data-largo='true'] { grid-template-columns: none; grid-template-rows: repeat(7, 1fr); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
  .fac-dia { text-align: center; font-size: 13px; font-weight: 600; color: #A9BDE8; }
  .fac-ventana { position: relative; display: flex; gap: 2px; height: 54px; padding: 3px 3px 18px; border-radius: 7px 7px 3px 3px; background: #0B1A40; }
  .fac-ventana i { flex: 1; border-radius: 4px 4px 1px 1px; background: #1D3570; }
  .fac-ventana em { position: absolute; left: 0; right: 0; bottom: 3px; text-align: center; font-style: normal; font-size: 12.5px; line-height: 1; font-weight: 700; color: #FFFFFF; }
  .fac-ventana[data-viene='true'] i { opacity: 0.5; }
  .fac-ventana[data-hoy='true'] { outline: 2px solid #FFFFFF; outline-offset: 1px; }
  .fac-ventanas[data-largo='true'] .fac-ventana { height: 22px; padding: 2px; gap: 1px; border-radius: 4px; }
  .fac-claves { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 14px 0 0; font-size: 14px; color: #DCE6FB; }
  .fac-claves span { display: inline-flex; align-items: center; gap: 6px; } .fac-claves i { width: 13px; height: 13px; border-radius: 4px; }
  @media (min-width: 700px) { .fac { padding: 26px 26px 20px; } .fac-ventana { height: 62px; } }
`

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  onAbrirReserva: (id: string) => void
  /** Solo el panel real: lleva a "Ganancias de Airbnb", donde se importan. */
  onImportarGanancias?: () => void
}

export default function Estadisticas({ negocio, reservas, clientes, onAbrirReserva, onImportarGanancias }: P) {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [desde, hasta] = periodoDe(periodo)
  const [desdeAntes, hastaAntes] = periodoAnterior(periodo)
  // Hasta dónde llega el tramo, y el mismo día del período anterior: se comparan tramos del mismo largo.
  const hastaHoy = hasta < HOY ? hasta : HOY
  const completo = hastaHoy === hasta
  const ahora = estadisticasDeEstadia(negocio, reservas, desde, hasta, HOY)
  const antes = estadisticasDeEstadia(negocio, reservas, desdeAntes, hastaAntes, completo ? hastaAntes : sumarDias(desdeAntes, diasEntre(desde, hastaHoy)))
  const vs = completo ? VS[periodo] : VS_HASTA_HOY[periodo]
  const hayAntes = antes.nochesOcupadas > 0

  const nombreDe = (unidadId: string) => negocio.propiedades.find(p => p.id === unidadId)?.nombre ?? ''
  /** Con qué reserva se cruza una estadía de Airbnb: quién es y sus fechas. */
  const conQuien = (reservaId: string) => {
    const r = reservas.find(x => x.id === reservaId)
    if (!r?.entrada || !r.salida) return ''
    const quien = clientePorId(r.clienteId, clientes)?.nombre
    return ` · pisa la reserva${quien ? ` de ${quien}` : ''} del ${rangoTxt(r.entrada, r.salida)}`
  }
  const importadas = negocio.ingresosExternos ?? []
  const canales = [
    { rotulo: 'Directo', valor: Math.round(ahora.porCanal.directo.ingresos), estadias: ahora.porCanal.directo.estadias },
    { rotulo: 'Tu sitio', valor: Math.round(ahora.porCanal.sitio.ingresos), estadias: ahora.porCanal.sitio.estadias },
    { rotulo: 'Airbnb', valor: Math.round(ahora.porCanal.airbnb.ingresos), estadias: ahora.porCanal.airbnb.estadias },
  ]
  // Noches que Airbnb tiene reservadas en el calendario y que no están en las ganancias importadas: ocupación sin plata.
  const sinPlata = ahora.nochesDeAirbnbSinImportar

  // La conclusión, contra el mismo tramo de antes. Menos de 3% para cualquier lado es lo mismo.
  const cambio = variacion(ahora.ingresos, antes.ingresos)
  const entro = pesos(Math.round(ahora.ingresos))
  const titular = ahora.nochesOcupadas === 0 ? 'Todavía no hubo noches con gente' : cambio === null || !hayAntes ? `Entraron ${entro}` : Math.abs(cambio) < 3 ? 'Venís igual que antes' : cambio > 0 ? 'Venís mejor que antes' : 'Venís más flojo que antes'
  const noches = nochesConGente(negocio, reservas, desde, hasta)
  const total = negocio.propiedades.length
  const flojos = diasFlojos(noches.filter(x => x.fecha <= hastaHoy), total)
  const colorDe = (id: string) => colorDeLlave(negocio.propiedades.findIndex(p => p.id === id))
  const mayorIngreso = Math.max(1, ...ahora.porPropiedad.map(p => p.ingresos))
  const partes = [...canales, ...(ahora.porMes.noches > 0 ? [{ rotulo: 'Por mes', valor: Math.round(ahora.porMes.ingresos), estadias: 0 }] : [])].filter(c => c.valor > 0 || c.estadias > 0)
  const mayorCanal = Math.max(1, ...partes.map(c => c.valor))

  return (
    <div className="rv-pagina res"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={ahora.nochesOcupadas === 0 ? 'Cuando alguien se aloje, acá vas a ver cómo te va.' : <>
        {titular.startsWith('Entraron') ? null : <>Entraron <b>{entro}</b>{cambio !== null && Math.abs(cambio) >= 3 && <>, {cuantoMas(cambio)} que en {vs}</>}. </>}
        {ahora.porVenir.noches > 0 && <>Y ya tenés reservados otros <b>{pesos(Math.round(ahora.porVenir.ingresos))}</b> para lo que queda.</>}
      </>}>{titular}</Titular>
      <Opciones label="Período" valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />

      {ahora.cruces.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <Nota tono="aviso">
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={15} aria-hidden /> Airbnb tiene una estadía sobre noches que también tenés reservadas acá</b>
              {ahora.cruces.map(x => (
                <span key={`${x.codigo}-${x.reservaId}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '6px 0' }}>
                  <span>{nombreDe(x.unidadId)} · {rangoTxt(x.entrada, x.salida)} · código <span className="rv-num">{x.codigo}</span>{conQuien(x.reservaId)}</span>
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => onAbrirReserva(x.reservaId)}>Ver la reserva</button>
                </span>
              ))}
              <span className="rv-ayuda" style={{ display: 'block', marginTop: 4 }}>Revisá a qué propiedad uniste ese aviso al importar, o si fue una doble reserva. Esas noches se cuentan una sola vez.</span>
            </span>
          </Nota>
        </div>
      )}

      <section className="fac" aria-label={`${cuenta(ahora.nochesOcupadas, 'noche', 'noches')} con gente de ${ahora.nochesDisponibles}`}>
        <div className="fac-cab"><b>{Math.round(ahora.ocupacion * 100)}%<small>ocupado</small></b><p>{ahora.nochesOcupadas} de {ahora.nochesDisponibles} noches con gente.{flojos ? ` Lo más flojo: los ${flojos}.` : ''}</p></div>
        <div className="fac-ventanas" data-largo={noches.length > 31} aria-hidden>
          {noches.length <= 31 && DIAS_CORTOS.map(d => <span key={d} className="fac-dia">{d[0]}</span>)}
          {noches.map((x, i) => (
            <span key={x.fecha} className="fac-ventana" data-viene={x.fecha > HOY} data-hoy={x.fecha === HOY} style={i === 0 ? (noches.length <= 31 ? { gridColumnStart: diaSemana(x.fecha) + 1 } : { gridRowStart: diaSemana(x.fecha) + 1 }) : undefined}>
              {total <= 6 ? negocio.propiedades.map(p => <i key={p.id} style={x.ocupadas.includes(p.id) ? { background: colorDe(p.id) } : undefined} />) : <i style={{ background: `color-mix(in srgb, #9FD0FF ${Math.round((x.ocupadas.length / total) * 100)}%, transparent)` }} />}
              {noches.length <= 31 && <em>{Number(x.fecha.slice(8))}</em>}
            </span>
          ))}
        </div>
        {total <= 6 && <p className="fac-claves">{negocio.propiedades.map(p => <span key={p.id}><i style={{ background: colorDe(p.id) }} />{p.nombre}</span>)}</p>}
      </section>
      {(ahora.otrasMonedas.length > 0 || sinPlata > 0) && (
        <div className="rv-pila" style={{ margin: '14px 0' }}>
          {ahora.otrasMonedas.length > 0 && (
            <Nota tono="info"><span>Además, Airbnb te pagó {ahora.otrasMonedas.map(o => `${enMoneda(o.moneda, o.neto)} por ${cuenta(o.estadias, 'estadía', 'estadías')}`).join(' y ')}. No se suma a los pesos ni entra en los promedios; sus noches sí cuentan como ocupadas.</span></Nota>
          )}
          {sinPlata > 0 && (
            <Nota tono="info">
              <span style={{ flex: 1, minWidth: 0 }}>Hay {cuenta(sinPlata, 'noche de Airbnb', 'noches de Airbnb')} sin su plata: {sinPlata === 1 ? 'cuenta como ocupada' : 'cuentan como ocupadas'}, pero lo que cobraste por {sinPlata === 1 ? 'ella' : 'ellas'} no está importado.</span>
              {onImportarGanancias && <button type="button" className="rv-btn rv-btn--sm" onClick={onImportarGanancias}>Importar ganancias</button>}
            </Nota>
          )}
        </div>
      )}

      <div className="res-dos">
        <section>
          <h2>Cuánto dejó cada una</h2>
          <ul className="res-lista">{[...ahora.porPropiedad].sort((a, b) => b.ingresos - a.ingresos).map(p => {
            const i = negocio.propiedades.findIndex(x => x.id === p.unidadId)
            return <Parte key={p.unidadId} dibujo={i >= 0 ? <Llavero i={i} sigla={siglaDeUnidad(p.nombre)} size={38} /> : <span />} nombre={p.nombre} valor={pesos(Math.round(p.ingresos))} parte={p.ingresos / mayorIngreso} detalle={`${Math.round(p.ocupacion * 100)}% ocupada${p.precioPorNoche !== null ? `, a ${pesos(Math.round(p.precioPorNoche))} la noche` : ''}`} />
          })}</ul>
        </section>
        {partes.length > 0 && <section>
          <h2>Por dónde llegaron</h2>
          <ul className="res-lista">{partes.map(c => <Parte key={c.rotulo} nombre={c.rotulo === 'Directo' ? 'Te escribieron a vos' : c.rotulo} valor={pesos(c.valor)} parte={c.valor / mayorCanal} detalle={c.rotulo === 'Por mes' ? cuenta(ahora.porMes.noches, 'noche alquilada por mes', 'noches alquiladas por mes') : `${cuenta(c.estadias, 'estadía', 'estadías')}${c.rotulo === 'Airbnb' ? ', sin la comisión' : ''}`} />)}</ul>
        </section>}
      </div>

      <dl className="res-datos">
        <div><dt>Cada noche vendida</dt><dd>{ahora.precioPorNoche === null ? '—' : pesos(Math.round(ahora.precioPorNoche))}</dd></div>
        <div><dt>Se quedan</dt><dd>{ahora.estadiaPromedio === null ? '—' : `${numero(ahora.estadiaPromedio)} ${ahora.estadiaPromedio === 1 ? 'noche' : 'noches'}`}</dd></div>
        <div><dt>Reservan antes</dt><dd>{ahora.anticipacionPromedio === null ? '—' : `${numero(ahora.anticipacionPromedio, 0)} ${Math.round(ahora.anticipacionPromedio) === 1 ? 'día' : 'días'}`}</dd></div>
      </dl>
      <PorCobrar negocio={negocio} reservas={reservas} clientes={clientes} onAbrirReserva={onAbrirReserva} />

      {onImportarGanancias && importadas.length === 0 && negocio.calendariosExternos.length > 0 && sinPlata === 0 && (
        <div style={{ marginTop: 14 }}>
          <Nota tono="info">
            <span style={{ flex: 1, minWidth: 0 }}>De Airbnb acá se ven las noches, no la plata. Importá tus ganancias para sumar lo que cobraste y las estadías de antes de conectar el calendario.</span>
            <button type="button" className="rv-btn rv-btn--sm" onClick={onImportarGanancias}>Importar ganancias</button>
          </Nota>
        </div>
      )}
    </div>
  )
}
