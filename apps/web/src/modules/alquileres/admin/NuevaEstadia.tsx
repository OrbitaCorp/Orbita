// Cargar una reserva por noche, en el orden en que la piden por teléfono:
// ¿cuándo?, ¿cuál está libre?, ¿para quién?, ¿cuánto? Se ve un paso por vez;
// lo ya elegido queda arriba en un renglón y se toca para cambiarlo. La lista
// de propiedades trae solo las libres para esas fechas, con su total: no hay
// que adivinar cuál tiene lugar. Pensado para el pulgar: nada de desplegables.
//
// Lo que se alquila por mes, todos los meses, va en NuevoPorMes.tsx.
import { useContext, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Minus, Plus, Repeat } from 'lucide-react'
import { diaSemana, fechaCorta, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { chocaRango, motivoNoReservable, nochesEntre, nochesOcupadas, precioEstadia, salidaMaxima, type RangoOcupado } from '@/lib/reservas/estadia'
import { CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Area, Modal } from '@/design-system/reservas/piezas'
import { HOY, cuenta, esMensual, nochesTxt, palabrasDe, rangosOcupados, senaPara, type Cliente, type MetodoDePago, type NegocioAlquiler, type Propiedad, type Reserva } from '../datos'
import { CampoNumero, idNuevo } from './configuracion/comun'
import { BotonFinal, ElegirMetodo, ElegirPersona, Facil, Hecho } from './facil'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { AccesosDeReserva } from './modulos/accesos'
import { AvisoDeCliente } from './modulos/situacion'

type Paso = 'cuando' | 'cual' | 'quien' | 'plata'
export interface Opcion { p: Propiedad; i: number; total: number; motivo: string | null; ocupada: boolean }

/** Cada propiedad por noche para esas fechas: su total, y por qué no si no se puede. Primero las que sí, de la más barata. */
export function opcionesPara(n: NegocioAlquiler, reservas: Reserva[], entrada: ISO, salida: ISO, personas: number): Opcion[] {
  return n.propiedades.map((p, i) => ({ p, i })).filter(({ p }) => !esMensual(p)).map(({ p, i }) => {
    const ocupadas = rangosOcupados(n, reservas, p.id)
    const ocupada = !!chocaRango(entrada, salida, ocupadas)
    const motivo = ocupada ? 'Ocupada esos días' : personas > p.huespedes ? `Entran hasta ${p.huespedes}` : motivoNoReservable(entrada, salida, p.tarifa, ocupadas)
    return { p, i, total: precioEstadia(entrada, salida, p.tarifa).total, motivo, ocupada }
  }).sort((a, b) => Number(!!a.motivo) - Number(!!b.motivo) || a.total - b.total || a.i - b.i)
}

/** Lo que más se pregunta: esta noche, este finde (viernes a domingo) y el otro. */
export function atajosDe(hoy: ISO): { label: string; entrada: ISO; salida: ISO }[] {
  const d = diaSemana(hoy)
  // Sábado o domingo: lo que queda de este finde es "esta noche". Van los dos que siguen.
  const viernes = sumarDias(hoy, d <= 4 ? 4 - d : 11 - d)
  return [
    { label: 'Esta noche', entrada: hoy, salida: sumarDias(hoy, 1) },
    { label: d <= 4 ? 'Este finde' : 'Finde que viene', entrada: viernes, salida: sumarDias(viernes, 2) },
    { label: d <= 4 ? 'El otro finde' : 'El siguiente', entrada: sumarDias(viernes, 7), salida: sumarDias(viernes, 9) },
  ]
}

/**
 * Hasta cuándo sería ese atajo: si lo que está libre pide más noches que las del atajo, las que pide. Así "Esta noche"
 * ofrece dos noches en lugar de decir que no hay lugar. null = no hay ninguna libre.
 */
export function salidaDeAtajo(a: { entrada: ISO; salida: ISO }, unidades: { minNoches: number; ocupadas: RangoOcupado[] }[]): ISO | null {
  const pedidas = nochesEntre(a.entrada, a.salida)
  return unidades.map(u => ({ s: sumarDias(a.entrada, Math.max(pedidas, u.minNoches)), u })).filter(x => !chocaRango(a.entrada, x.s, x.u.ocupadas)).map(x => x.s).sort()[0] ?? null
}

export function NuevaEstadia({ negocio, reservas, clientes, pre, onCerrar, onReservar, onPorMes }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; pre: Partial<Reserva>; onCerrar: () => void; onReservar: (r: Reserva, c: Cliente) => Promise<string | null>; onPorMes: (unidadId: string) => void }) {
  const { crearContrato } = useContext(AccesosDeReserva)
  const palabras = palabrasDe(negocio)
  const porNoche = negocio.propiedades.filter(p => !esMensual(p))
  const porMes = negocio.propiedades.filter(p => esMensual(p))
  const [rango, setRango] = useState<Rango>({ entrada: pre.entrada ?? null, salida: pre.salida ?? null })
  const [mes, setMes] = useState<ISO>(pre.entrada ?? HOY)
  const [personas, setPersonas] = useState(pre.huespedes ?? 2)
  const [unidadId, setUnidadId] = useState(pre.unidadId ?? (porNoche.length === 1 ? porNoche[0].id : ''))
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [acordado, setAcordado] = useState<number | null>(null)
  const [cambiaPrecio, setCambiaPrecio] = useState(false)
  const [yaPago, setYaPago] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const [conNota, setConNota] = useState(false)
  const [nota, setNota] = useState('')
  const [abierto, setAbierto] = useState<Paso | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Lo toma el botón de agregar a alguien nuevo: el clic y el toque seguidos no lo guardan dos veces.
  const mandando = useRef(false)

  const { entrada, salida } = rango
  const hayFechas = !!entrada && !!salida
  const opciones = hayFechas ? opcionesPara(negocio, reservas, entrada, salida, personas) : []
  const opcion = opciones.find(o => o.p.id === unidadId && !o.motivo)
  const quien: Cliente | null = cliente
  const paso: Paso = abierto ?? (!hayFechas ? 'cuando' : !opcion ? 'cual' : !quien ? 'quien' : 'plata')
  const total = opcion ? acordado ?? opcion.total : 0
  const sena = opcion ? (acordado !== null ? senaPara(negocio, acordado, acordado) : senaPara(negocio, precioEstadia(entrada!, salida!, opcion.p.tarifa).subtotal, opcion.total)) : 0

  // Una noche está ocupada en el calendario si no queda ninguna libre (o si ya se eligió cuál, si esa no está).
  const fija = pre.unidadId ? porNoche.find(p => p.id === pre.unidadId) : undefined
  const miradas = (fija ? [fija] : porNoche).map(p => rangosOcupados(negocio, reservas, p.id))
  const tomadas = miradas.map(nochesOcupadas)
  const topeDe = (e: ISO) => miradas.map((o: RangoOcupado[]) => salidaMaxima(e, o)).filter((x): x is ISO => !!x).sort().at(-1) ?? null
  const elegirFechas = (r: Rango) => { setRango(r); setAcordado(null); setError(''); if (r.entrada && r.salida) setAbierto(null); else setAbierto('cuando') }

  const agendar = async () => {
    if (!opcion || !quien || !entrada || !salida) { setAbierto(null); setError(!hayFechas ? 'Elegí las fechas.' : !opcion ? `Elegí ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}.` : `Falta para quién es.`); return }
    if (total <= 0) { setError('Escribí el precio.'); return }
    if (mandando.current) return
    mandando.current = true
    setError(''); setGuardando(true)
    const senaYa = sena > 0 && yaPago
    const motivo = await onReservar({
      id: idNuevo('n'), unidadId: opcion.p.id, clienteId: quien.id, creada: HOY, extras: [], total, sena, senaPagada: senaYa, saldoPagado: false, estado: sena > 0 && !senaYa ? 'pendiente' : 'confirmada',
      ...(senaYa ? { pagoMetodo: metodo } : {}), ...(acordado !== null ? { precioAcordado: true } : {}), nota: nota.trim() || undefined, entrada, salida, huespedes: personas,
    }, quien)
    mandando.current = false
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }

  const hecho = (p: Paso, contenido: ReactNode, dibujo?: ReactNode) => <Hecho dibujo={dibujo} onCambiar={() => setAbierto(p)}>{contenido}</Hecho>
  const elegirCliente = (c: Cliente) => { setCliente(c); setAbierto(null); setError('') }
  const ocupadasTxt = opciones.filter(o => o.ocupada).length

  return (
    <Modal titulo="Nueva reserva" onCerrar={onCerrar} ancho={520} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal onClick={() => void agendar()} disabled={guardando || !opcion || !quien} aria-busy={guardando}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : opcion ? `Agendar por ${pesos(total)}` : 'Agendar'}</BotonFinal>
    </>}>
      <Facil>
        {/* 1 · Cuándo */}
        {paso !== 'cuando' ? hecho('cuando', <>{rangoTxt(entrada!, salida!)}<small>{nochesTxt(nochesEntre(entrada!, salida!))}</small></>) : (
          <section className="aln-paso">
            <h3>¿Cuándo?</h3>
            <div className="aln-atajos">
              {atajosDe(HOY).map(a => {
                const hasta = salidaDeAtajo(a, (fija ? [fija] : porNoche).map((p, i) => ({ minNoches: p.tarifa.minNoches, ocupadas: miradas[i] })))
                const de = hasta ? nochesEntre(a.entrada, hasta) : 0
                return <button key={a.label} type="button" className="aln-atajo" disabled={!hasta} onClick={() => { setMes(a.entrada); elegirFechas({ entrada: a.entrada, salida: hasta }) }}>{a.label}<small>{!hasta ? 'sin lugar' : de > nochesEntre(a.entrada, a.salida) ? `desde ${nochesTxt(de)}` : fechaCorta(a.entrada)}</small></button>
              })}
            </div>
            {(crearContrato || porMes.length > 0) && <button type="button" className="aln-op" style={{ paddingLeft: 14, margin: '8px 0 14px' }} onClick={() => onPorMes(pre.unidadId ?? (crearContrato ? '' : porMes[0].id))}><Repeat size={21} aria-hidden style={{ flexShrink: 0, color: 'var(--color-primary)' }} /><span>Es por mes, todos los meses<small>A la misma persona, con un pago por mes</small></span><ChevronRight size={18} aria-hidden /></button>}
            <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} minMes={HOY} rango={rango} onRango={elegirFechas} estadoDe={f => ({ deshabilitado: f < HOY, ocupado: tomadas.every(t => t.has(f)) })} salidaMaxima={topeDe} />
            <p className="aln-guia">{!entrada ? 'Tocá el día que llegan.' : !salida ? `Llegan el ${fechaCorta(entrada)}. Ahora tocá el día que se van.` : 'Para cambiarlas, tocá otro día de llegada.'}</p>
          </section>
        )}

        {/* 2 · Cuál */}
        {hayFechas && paso !== 'cuando' && (paso !== 'cual' && opcion ? hecho('cual', <>{opcion.p.nombre}<small>{cuenta(personas, 'persona', 'personas')} · {pesos(opcion.total)}</small></>, <Llavero i={opcion.i} sigla={siglaDeUnidad(opcion.p.nombre)} size={38} />) : paso === 'cual' && (
          <section className="aln-paso">
            <h3>{opciones.some(o => !o.motivo) ? '¿Cuál?' : 'No hay lugar'}</h3>
            <div className="aln-gente" role="group" aria-label="Cuántas personas">
              <span>Personas</span>
              <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPersonas(Math.max(1, personas - 1))} disabled={personas <= 1} aria-label="Una menos"><Minus size={18} aria-hidden /></button>
              <b aria-live="polite">{personas}</b>
              <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPersonas(personas + 1)} disabled={personas >= Math.max(...porNoche.map(p => p.huespedes))} aria-label="Una más"><Plus size={18} aria-hidden /></button>
            </div>
            <ul className="aln-lista">
              {opciones.filter(o => !o.ocupada).map(o => (
                <li key={o.p.id}><button type="button" className="aln-op" disabled={!!o.motivo} onClick={() => { setUnidadId(o.p.id); setAcordado(null); setAbierto(null); setError('') }}>
                  <Llavero i={o.i} sigla={siglaDeUnidad(o.p.nombre)} size={42} /><span>{o.p.nombre}<small>{o.motivo ?? `Entran hasta ${o.p.huespedes}`}</small></span><strong>{pesos(o.total)}</strong>
                </button></li>
              ))}
            </ul>
            {ocupadasTxt > 0 && <p className="aln-guia">{opciones.length === ocupadasTxt ? `Está todo ocupado del ${rangoTxt(entrada!, salida!)}. Probá con otras fechas.` : `${cuenta(ocupadasTxt, `${palabras.unidad} más está ocupada`, `${palabras.unidades} más están ocupadas`)} esos días.`}</p>}
          </section>
        ))}

        {/* 3 · Para quién */}
        {opcion && paso !== 'cuando' && paso !== 'cual' && (paso !== 'quien' && quien ? <>{hecho('quien', <>{quien.nombre}{quien.telefono && <small>{quien.telefono}</small>}</>)}<AvisoDeCliente id={quien.id} /></> : paso === 'quien' && (
          <section className="aln-paso">
            <h3>¿Para quién?</h3>
            <ElegirPersona clientes={clientes} reservas={reservas} onElegir={elegirCliente} />
          </section>
        ))}

        {/* 4 · Cuánto */}
        {paso === 'plata' && opcion && (
          <section className="aln-paso">
            <h3>¿Cuánto?</h3>
            <p className="aln-total"><span>Total</span><b>{pesos(total)}</b></p>
            {cambiaPrecio ? <CampoNumero label="El precio que arreglaron" plata valor={total} onValor={setAcordado} ayuda={`Con tus precios serían ${pesos(opcion.total)}.`} /> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15 }} onClick={() => setCambiaPrecio(true)}>Arreglamos otro precio</button>}
            {sena > 0 && (
              <>
                <div className="aln-dos" style={{ marginTop: 14 }} role="group" aria-label="La seña">
                  <button type="button" className="aln-medio" aria-pressed={!yaPago} onClick={() => setYaPago(false)}>Falta la seña<small>{pesos(sena)}</small></button>
                  <button type="button" className="aln-medio" aria-pressed={yaPago} onClick={() => setYaPago(true)}>Ya la pagó<small>queda confirmada</small></button>
                </div>
                {yaPago && <ElegirMetodo titulo="¿Cómo la pagó?" valor={metodo} onChange={setMetodo} />}
              </>
            )}
            {conNota ? <div style={{ marginTop: 14 }}><Area label="Nota" value={nota} onChange={setNota} maxLength={300} placeholder="Vienen con perro, llegan tarde…" /></div> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, marginTop: 6 }} onClick={() => setConNota(true)}><Plus size={16} aria-hidden /> Agregar una nota</button>}
          </section>
        )}

        {/* Lo que falta, para saber cuánto queda. */}
        {paso === 'cuando' && <p className="aln-falta">Después: cuál, para quién y cuánto</p>}
        {paso === 'cual' && <p className="aln-falta">Después: para quién y cuánto</p>}
      </Facil>
    </Modal>
  )
}
