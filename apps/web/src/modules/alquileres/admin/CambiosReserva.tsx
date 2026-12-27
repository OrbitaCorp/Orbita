// Las dos ventanas que cambian una reserva ya hecha: registrar un pago (cuánto
// y cómo) y cambiar las fechas, la propiedad o el precio de una estadía. Se
// abren desde la ficha (Detalle, en Reservas.tsx) y no se cierran hasta saber
// que quedó guardado: si la API lo rechaza, el motivo se ve al lado del botón.
import { useState } from 'react'
import { Check } from 'lucide-react'
import { fechaCorta, rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { chocaRango, nochesEntre, nochesOcupadas, precioEstadia, salidaMaxima } from '@/lib/reservas/estadia'
import { CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Modal } from '@/design-system/reservas/piezas'
import { HOY, esMensual, nochesTxt, pagadoDe, palabrasDe, rangosOcupados, type CambioReserva, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../datos'
import { CampoNumero } from './configuracion/comun'
import { BotonFinal, ElegirLlaves, ElegirMetodo, Facil } from './facil'

/** Guarda un cambio: null si quedó, o por qué no. */
export type Cambiar = (id: string, cambio: CambioReserva, aviso?: string) => Promise<string | null>

/** Guardar y cerrar recién cuando quedó; si no, el motivo al lado del botón. */
function useGuardar(onCerrar: () => void) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async (bloqueado: string | null, hacer: () => Promise<string | null>) => {
    if (bloqueado) { setError(bloqueado); return }
    setError(''); setGuardando(true)
    const motivo = await hacer()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return { error, guardando, guardar }
}

/**
 * Lo que cambia en una reserva cuando entra un pago. En una pendiente, al completar la seña queda confirmada; con menos,
 * el pago se anota y sigue pendiente (y ya no se libera sola).
 */
export function cambioPorPago(r: Reserva, monto: number, metodo: MetodoDePago): CambioReserva {
  const pagado = pagadoDe(r) + monto
  return {
    pago: { monto, metodo }, pagado, pagoMetodo: metodo,
    senaPagada: r.sena > 0 && pagado >= r.sena, saldoPagado: pagado >= r.total,
    ...(r.estado === 'pendiente' && pagado >= r.sena ? { estado: 'confirmada' as const } : {}),
  }
}

/** Cobrar: cuánto (casi siempre todo, o la seña) y cómo, con dos toques. */
export function RegistrarPago({ reserva: r, quien, onCerrar, onCambiar }: { reserva: Reserva; quien: string; onCerrar: () => void; onCambiar: Cambiar }) {
  const falta = Math.max(0, r.total - pagadoDe(r))
  const faltaSena = r.estado === 'pendiente' ? Math.max(0, r.sena - pagadoDe(r)) : 0
  const montos = [...(faltaSena > 0 && faltaSena < falta ? [{ id: 'sena', label: 'La seña', monto: faltaSena }] : []), { id: 'todo', label: 'Todo', monto: falta }]
  const [cual, setCual] = useState(montos[0].id)
  const [otro, setOtro] = useState(0)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const { error, guardando, guardar } = useGuardar(onCerrar)
  const monto = cual === 'otro' ? otro : montos.find(m => m.id === cual)?.monto ?? 0
  const cambio = cambioPorPago(r, monto, metodo)
  const bloqueado = monto <= 0 ? 'Escribí cuánto te pagaron.' : monto > falta ? `Es más de lo que falta (${pesos(falta)}).` : null
  const resumen = bloqueado ? (cual === 'otro' && otro > 0 ? bloqueado : '')
    : r.estado === 'pendiente' && !cambio.estado ? `Queda anotado. Para confirmarla faltan ${pesos(faltaSena - monto)} de la seña.`
      : `${cambio.estado ? 'La reserva queda confirmada' : 'Queda anotado'}${falta - monto > 0 ? ` y faltan ${pesos(falta - monto)}.` : ' y no debe nada más.'}`
  return (
    <Modal titulo="Cobrar" bajada={quien} ancho={480} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal plata disabled={guardando || !!bloqueado} aria-busy={guardando} onClick={() => void guardar(bloqueado, () => onCambiar(r.id, cambio, cambio.estado ? 'Pago registrado. Reserva confirmada.' : 'Pago registrado.'))}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : monto > 0 ? `Cobré ${pesos(monto)}` : 'Cobré'}</BotonFinal>
    </>}>
      <Facil>
        <h3>¿Cuánto te pagó?</h3>
        <div className="aln-dos" role="group" aria-label="Cuánto">
          {montos.map(m => <button key={m.id} type="button" className="aln-medio" aria-pressed={cual === m.id} onClick={() => setCual(m.id)}>{m.label}<small>{pesos(m.monto)}</small></button>)}
          <button type="button" className="aln-medio" aria-pressed={cual === 'otro'} onClick={() => setCual('otro')}>Otro monto<small>una parte</small></button>
        </div>
        {cual === 'otro' && <CampoNumero label="Cuánto" plata valor={otro} onValor={setOtro} ayuda={`Falta ${pesos(falta)} en total.`} />}
        <ElegirMetodo valor={metodo} onChange={setMetodo} />
        <p className="aln-guia" aria-live="polite">{resumen}</p>
      </Facil>
    </Modal>
  )
}

/** Por qué no se puede llevar la reserva a esas fechas, o null. La reserva no choca consigo misma. */
export function motivoDeNoMover(n: NegocioAlquiler, reservas: Reserva[], r: Reserva, a: { unidadId: string; entrada: ISO; salida: ISO }, hoy: ISO = HOY): string | null {
  const p = n.propiedades.find(x => x.id === a.unidadId)
  if (!p) return `Elegí ${palabrasDe(n).genero === 'm' ? 'un' : 'una'} ${palabrasDe(n).unidad}.`
  if (a.salida <= a.entrada) return 'La salida tiene que ser después de la entrada.'
  // Una estadía en curso conserva su entrada: se puede alargar o acortar.
  if (a.entrada < hoy && a.entrada !== r.entrada) return 'La entrada no puede ser un día que ya pasó.'
  if (nochesEntre(a.entrada, a.salida) < p.tarifa.minNoches) return `La estadía mínima en ${p.nombre} es de ${nochesTxt(p.tarifa.minNoches)}.`
  const choque = chocaRango(a.entrada, a.salida, rangosOcupados(n, reservas, a.unidadId), r.id)
  if (choque) return `${p.nombre} está ${choque.tipo === 'bloqueo' ? 'bloqueada' : 'reservada'} del ${rangoTxt(choque.entrada, choque.salida)}.`
  return null
}

/** Cambiar una estadía: las fechas en el calendario, cuál entre las libres para esas fechas, y el precio que resulta. */
export function MoverReserva({ negocio, reservas, reserva: r, quien, onCerrar, onCambiar }: { negocio: NegocioAlquiler; reservas: Reserva[]; reserva: Reserva; quien: string; onCerrar: () => void; onCambiar: Cambiar }) {
  const opciones = negocio.propiedades.map((p, i) => ({ p, i })).filter(({ p }) => !esMensual(p))
  const [unidadId, setUnidadId] = useState(r.unidadId)
  const [rango, setRango] = useState<Rango>({ entrada: r.entrada ?? HOY, salida: r.salida ?? HOY })
  const [mes, setMes] = useState<ISO>(r.entrada ?? HOY)
  // El precio escrito a mano; null = el que corresponde a lo elegido.
  const [aMano, setAMano] = useState<number | null>(null)
  const [conPrecio, setConPrecio] = useState(false)
  const { error, guardando, guardar } = useGuardar(onCerrar)
  const { entrada, salida } = rango
  const p = opciones.find(x => x.p.id === unidadId)?.p
  const iguales = unidadId === r.unidadId && entrada === r.entrada && salida === r.salida
  const deLista = p && entrada && salida ? precioEstadia(entrada, salida, p.tarifa).total : r.total
  const precio = aMano ?? (iguales ? r.total : deLista)
  const pagado = pagadoDe(r)
  const motivo = entrada && salida ? motivoDeNoMover(negocio, reservas, r, { unidadId, entrada, salida }) : 'Tocá el día en que se va.'
  const bloqueado = motivo ?? (iguales && precio === r.total ? 'Todavía no cambiaste nada.' : precio <= 0 ? 'Escribí el precio.' : null)
  // La suya no la tapa: se puede correr un día sobre sus propias noches. La entrada de una en curso se conserva.
  const ocupadas = rangosOcupados(negocio, reservas, unidadId).filter(o => o.id !== r.id)
  const tomadas = nochesOcupadas(ocupadas)
  const enCurso = !!r.entrada && r.entrada < HOY
  return (
    <Modal titulo="Cambiar la reserva" bajada={quien} ancho={520} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal disabled={guardando || !!bloqueado} aria-busy={guardando} onClick={() => void guardar(bloqueado, () => onCambiar(r.id, {
        unidadId, entrada: entrada!, salida: salida!, total: precio, ...(aMano !== null ? { precioAcordado: true } : {}), senaPagada: r.sena > 0 && pagado >= r.sena, saldoPagado: pagado >= precio,
      }, 'Reserva cambiada'))}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : 'Guardar el cambio'}</BotonFinal>
    </>}>
      <Facil>
        <h3>{entrada && salida ? <>{rangoTxt(entrada, salida)}</> : `Llega el ${fechaCorta(entrada ?? HOY)}, ¿hasta cuándo?`}</h3>
        <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} rango={rango} onRango={x => { setRango(enCurso && (!x.entrada || !x.salida) ? { entrada: r.entrada!, salida: null } : x); setAMano(null) }}
          estadoDe={f => ({ deshabilitado: f < HOY && f !== r.entrada, ocupado: tomadas.has(f) })} salidaMaxima={e => salidaMaxima(e, ocupadas)} />
        {motivo && <p className="rv-error" style={{ margin: 0, fontSize: 14.5 }}>{motivo}</p>}
        {opciones.length > 1 && <ElegirLlaves titulo="¿Dónde?" propiedades={opciones} elegidas={[unidadId]} onTocar={id => { setUnidadId(id); setAMano(null) }}
          motivoDe={x => (x.id !== unidadId && entrada && salida && motivoDeNoMover(negocio, reservas, r, { unidadId: x.id, entrada, salida }) ? 'no se puede' : null)} />}
        <p className="aln-total" style={{ marginTop: 10 }}><span>Total</span><span>{precio !== r.total && <s>{pesos(r.total)}</s>}<b>{pesos(precio)}</b></span></p>
        {conPrecio ? <CampoNumero label="El precio que arreglaron" plata valor={precio} onValor={setAMano} ayuda={precio !== deLista ? `Con tus precios serían ${pesos(deLista)}.` : undefined} /> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, alignSelf: 'flex-start' }} onClick={() => setConPrecio(true)}>Arreglamos otro precio</button>}
        <p className="aln-guia" style={{ marginTop: 0 }}>{[pagado > precio ? `Ya pagó ${pesos(pagado)}: hay que devolverle ${pesos(pagado - precio)}.` : pagado > 0 ? `Ya pagó ${pesos(pagado)}: le faltan ${pesos(precio - pagado)}.` : '', iguales ? '' : 'Si dejó su email, le avisamos el cambio.'].filter(Boolean).join(' ')}</p>
      </Facil>
    </Modal>
  )
}
