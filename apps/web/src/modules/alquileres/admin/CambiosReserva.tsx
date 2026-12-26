// Las dos ventanas que cambian una reserva ya hecha: registrar un pago (cuánto
// y cómo) y cambiar las fechas, la propiedad o el precio de una estadía. Se
// abren desde la ficha (Detalle, en Reservas.tsx) y no se cierran hasta saber
// que quedó guardado: si la API lo rechaza, el motivo se ve al lado del botón.
import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { chocaRango, nochesEntre, precioEstadia } from '@/lib/reservas/estadia'
import { Campo, Modal, Selector } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, capital, esMensual, nochesTxt, pagadoDe, palabrasDe, rangosOcupados, type CambioReserva, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../datos'
import { CampoNumero } from './configuracion/comun'

/** Guarda un cambio: null si quedó, o por qué no. */
export type Cambiar = (id: string, cambio: CambioReserva, aviso?: string) => Promise<string | null>

function Ventana({ titulo, bajada, resumen, boton, bloqueado, onCerrar, onGuardar, children }: {
  titulo: string; bajada?: ReactNode; resumen?: ReactNode; boton: string; bloqueado?: string | null
  onCerrar: () => void; onGuardar: () => Promise<string | null>; children: ReactNode
}) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (bloqueado) { setError(bloqueado); return }
    setError('')
    setGuardando(true)
    const motivo = await onGuardar()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false)
    setError(motivo)
  }
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={520} onCerrar={onCerrar} pie={<>
      {error ? <span className="rv-modal-izq rv-error" role="alert">{error}</span> : <span className="rv-modal-izq rv-ayuda">{resumen}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
      <button type="button" className="rv-btn rv-btn--primario" onClick={() => { void guardar() }} disabled={guardando} aria-busy={guardando}><Check size={15} aria-hidden /> {guardando ? 'Guardando…' : boton}</button>
    </>}>
      <div className="rv-pila">{children}</div>
    </Modal>
  )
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

export function RegistrarPago({ reserva: r, quien, onCerrar, onCambiar }: { reserva: Reserva; quien: string; onCerrar: () => void; onCambiar: Cambiar }) {
  const falta = Math.max(0, r.total - pagadoDe(r))
  const faltaSena = Math.max(0, r.sena - pagadoDe(r))
  const [monto, setMonto] = useState(r.estado === 'pendiente' && faltaSena > 0 ? faltaSena : falta)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const cambio = cambioPorPago(r, monto, metodo)
  const queda = falta - monto
  const resumen = monto <= 0 || monto > falta ? ''
    : r.estado === 'pendiente' && !cambio.estado ? `Queda anotado. Para confirmarla faltan ${pesos(faltaSena - monto)} de la seña.`
      : queda > 0 ? `${cambio.estado ? 'Queda confirmada. ' : ''}Faltan ${pesos(queda)}.` : `${cambio.estado ? 'Queda confirmada y ' : 'Queda '}pagada entera.`
  return (
    <Ventana titulo="Registrar un pago" bajada={quien} resumen={resumen} boton={monto > 0 ? `Registrar ${pesos(monto)}` : 'Registrar'} onCerrar={onCerrar}
      bloqueado={monto <= 0 ? 'Escribí cuánto te pagaron.' : monto > falta ? `Es más de lo que falta (${pesos(falta)}).` : null}
      onGuardar={() => onCambiar(r.id, cambio, cambio.estado ? 'Pago registrado. Reserva confirmada.' : 'Pago registrado.')}>
      <div className="rv-dos">
        <CampoNumero label="Cuánto te pagaron" plata valor={monto} onValor={setMonto} ayuda={`Falta ${pesos(falta)} en total.`} />
        <Selector label="Cómo" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} />
      </div>
    </Ventana>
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

export function MoverReserva({ negocio, reservas, reserva: r, quien, onCerrar, onCambiar }: { negocio: NegocioAlquiler; reservas: Reserva[]; reserva: Reserva; quien: string; onCerrar: () => void; onCambiar: Cambiar }) {
  const palabras = palabrasDe(negocio)
  const opciones = negocio.propiedades.filter(p => !esMensual(p))
  const [unidadId, setUnidadId] = useState(r.unidadId)
  const [entrada, setEntrada] = useState<ISO>(r.entrada ?? HOY)
  const [salida, setSalida] = useState<ISO>(r.salida ?? HOY)
  // El precio escrito a mano; null = el que corresponde a lo elegido.
  const [aMano, setAMano] = useState<number | null>(null)
  const p = opciones.find(x => x.id === unidadId)
  const iguales = unidadId === r.unidadId && entrada === r.entrada && salida === r.salida
  const deLista = p && salida > entrada ? precioEstadia(entrada, salida, p.tarifa).total : r.total
  const precio = aMano ?? (iguales ? r.total : deLista)
  const pagado = pagadoDe(r)
  const motivo = motivoDeNoMover(negocio, reservas, r, { unidadId, entrada, salida })
  const diferencia = precio - r.total
  const resumen = [
    diferencia !== 0 ? `${diferencia > 0 ? 'Sube' : 'Baja'} ${pesos(Math.abs(diferencia))}.` : '',
    pagado > precio ? `Ya pagó ${pesos(pagado)}: hay que devolverle ${pesos(pagado - precio)}.` : pagado > 0 ? `Ya pagó ${pesos(pagado)}: le faltan ${pesos(precio - pagado)}.` : '',
  ].filter(Boolean).join(' ')
  return (
    <Ventana titulo="Cambiar la reserva" bajada={quien} resumen={resumen} boton="Guardar" onCerrar={onCerrar}
      bloqueado={iguales && precio === r.total ? 'Todavía no cambiaste nada.' : motivo ?? (precio <= 0 ? 'Escribí el precio.' : null)}
      onGuardar={() => onCambiar(r.id, {
        unidadId, entrada, salida, total: precio, ...(aMano !== null ? { precioAcordado: true } : {}),
        senaPagada: r.sena > 0 && pagado >= r.sena, saldoPagado: pagado >= precio,
      }, 'Reserva cambiada')}>
      {opciones.length > 1 && <Selector label={capital(palabras.unidad)} valor={unidadId} onChange={v => { setUnidadId(v); setAMano(null) }} opciones={opciones.map(x => ({ id: x.id, label: x.nombre }))} />}
      <div className="rv-dos">
        <Campo label="Entrada" type="date" value={entrada} min={r.entrada && r.entrada < HOY ? r.entrada : HOY} onChange={v => { if (v) { setEntrada(v); setAMano(null) } }} />
        <Campo label="Salida" type="date" value={salida} min={entrada} onChange={v => { if (v) { setSalida(v); setAMano(null) } }} />
      </div>
      {motivo ? <p className="rv-error" style={{ margin: 0 }}>{motivo}</p> : <p className="rv-ayuda" style={{ margin: 0 }}>{rangoTxt(entrada, salida)} · {nochesTxt(nochesEntre(entrada, salida))}. Si dejó su email, le avisamos el cambio de fechas.</p>}
      <CampoNumero label="Precio total" plata valor={precio} onValor={setAMano} ayuda={precio !== deLista ? `Con tus precios serían ${pesos(deLista)}.` : 'Sale de tus precios. Podés poner otro si arreglaste distinto.'} />
    </Ventana>
  )
}
