// Cargar un turno de una cancha (o una sala, un box) en el orden en que lo
// piden: qué día y a qué hora, en cuál, para quién y cuánto. Ahí mismo se dice
// si es una vez o un turno fijo ("todos los sábados a las 20"): hasta fin de
// mes, hasta una fecha o hasta que lo terminen. Un turno fijo crea una reserva
// por semana (la serie de siempre, datos/series.ts) y se maneja en su módulo.
import { useContext, useRef, useState, type ReactNode } from 'react'
import { Check, Plus, Repeat } from 'lucide-react'
import { DIAS_SEMANA, diaSemana, duracionTxt, fechaCorta, hhmm, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { franjasDelDia } from '@/lib/reservas/disponibilidad'
import { pesos, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { Area, Campo, Modal } from '@/design-system/reservas/piezas'
import { AHORA, HOY, aperturaDe, cuenta, senaPara, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../datos'
import { fechasDeSerie } from '../datos/registros'
import { libreEnFechas } from '../datos/series'
import { CampoNumero, idNuevo } from './configuracion/comun'
import { BotonFinal, ElegirMetodo, ElegirPersona, Facil, Hecho } from './facil'
import { AccesosDeReserva } from './modulos/accesos'
import { AvisoDeCliente } from './modulos/situacion'
import { Semana } from './Semana'

/** Lo ya elegido al abrir: la celda de la agenda, o la hora de Qué hay libre (con `repite`, para todas las semanas). */
export type PreReserva = Partial<Reserva> & { repite?: boolean; /** Desde un presupuesto aceptado: quién y por cuánto. */ persona?: Cliente; acordado?: number }
type Repite = 'no' | 'mes' | 'siempre' | 'fecha'
type Paso = 'cuando' | 'cual' | 'quien' | 'plata'

/** El último día del mes de esa fecha. */
export const finDeMes = (f: ISO): ISO => { const { anio, mes } = partes(f); return sumarDias(mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01`, -1) }
/** "sábados", "lunes": el día en plural. */
export const diasPlural = (dia: number) => { const d = DIAS_SEMANA[dia].toLowerCase(); return d.endsWith('s') ? d : `${d}s` }

export function NuevaCancha({ negocio, reservas, clientes, pre, onCerrar, onReservar }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; pre: PreReserva; onCerrar: () => void; onReservar: (r: Reserva, c: Cliente) => Promise<string | null> }) {
  const { crearSerie } = useContext(AccesosDeReserva)
  const [dia, setDia] = useState<ISO>(pre.fecha && pre.fecha >= HOY ? pre.fecha : HOY)
  const [repite, setRepite] = useState<Repite>(pre.repite && crearSerie ? 'siempre' : 'no')
  const [hastaCuando, setHastaCuando] = useState<ISO>(finDeMes(sumarDias(HOY, 60)))
  const [hora, setHora] = useState<number | null>(pre.inicio ?? null)
  const [turnos, setTurnos] = useState(1)
  const [unidadId, setUnidadId] = useState(pre.unidadId ?? (negocio.unidades.length === 1 ? negocio.unidades[0].id : ''))
  const [persona, setPersona] = useState<Cliente | null>(pre.persona ?? null)
  const [extras, setExtras] = useState<string[]>([])
  const [acordado, setAcordado] = useState<number | null>(pre.acordado ?? null)
  const [cambiaPrecio, setCambiaPrecio] = useState(false)
  const [yaPago, setYaPago] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const [nota, setNota] = useState<string | null>(pre.nota ?? null)
  const [abierto, setAbierto] = useState<Paso | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const mandando = useRef(false)

  const fijo = repite !== 'no'
  const nDia = diaSemana(dia)
  const hasta = repite === 'mes' ? finDeMes(dia) : repite === 'fecha' ? hastaCuando : undefined
  // Hoy a una hora que ya pasó: un fijo arranca la semana que viene; un turno suelto no se ofrece.
  const fechasPara = (h: number): ISO[] => (fijo ? fechasDeSerie({ dia: nDia, desde: dia, hasta }, HOY) : [dia]).filter(f => f !== HOY || h >= AHORA)
  const largo = negocio.duracionMin * turnos
  const mirar = (id: string, h: number, min = largo) => libreEnFechas(negocio, reservas, id, fechasPara(h), h, h + min)
  const horas = franjasDelDia(aperturaDe(negocio, dia), [], { paso: negocio.pasoMin, duracion: negocio.duracionMin }).map(f => f.inicio)
  const unidades = pre.unidadId ? negocio.unidades.filter(u => u.id === pre.unidadId) : negocio.unidades
  const enHora = (h: number) => { const l = unidades.map(u => mirar(u.id, h, negocio.duracionMin)); return { enteras: l.filter(x => x.libres.length > 0 && !x.tomadas.length).length, algo: l.some(x => x.libres.length > 0), mejor: Math.max(0, ...l.map(x => x.libres.length)) } }
  const hayElDia = (f: ISO) => franjasDelDia(aperturaDe(negocio, f), [], { paso: negocio.pasoMin, duracion: negocio.duracionMin }).some(x => (f !== HOY || x.inicio >= AHORA) && unidades.some(u => libreEnFechas(negocio, reservas, u.id, [f], x.inicio, x.fin).libres.length > 0))

  const unidad = negocio.unidades.find(u => u.id === unidadId)
  const estado = unidad && hora !== null ? mirar(unidad.id, hora) : null
  const sirve = !!estado && estado.libres.length > 0
  const paso: Paso = abierto ?? (hora === null || !enHora(hora).algo ? 'cuando' : !sirve ? 'cual' : !persona ? 'quien' : 'plata')
  const deLista = unidad && hora !== null ? precioTurnosSeguidos(unidad.tarifaHora, negocio.duracionMin, turnos, nDia, hora, negocio.reglasPrecio).final : 0
  const conExtras = fijo ? 0 : negocio.extras.filter(e => extras.includes(e.id)).reduce((s, e) => s + e.precio, 0)
  const precio = acordado ?? deLista + conExtras
  const sena = fijo ? 0 : acordado !== null ? senaPara(negocio, acordado, acordado) : senaPara(negocio, deLista, precio)
  const veces = estado?.libres.length ?? 0
  const topeDeTurnos = fijo ? Math.min(12, Math.max(1, Math.floor((negocio.apertura.hasta - negocio.apertura.desde) / negocio.duracionMin))) : negocio.maxFranjas
  const elegirHora = (h: number) => { setHora(h); setAcordado(pre.acordado ?? null); setError(''); setAbierto(null) }

  const agendar = async () => {
    if (!unidad || hora === null || !estado || !sirve || !persona) { setAbierto(null); return }
    if (precio <= 0) { setError('Escribí el precio.'); return }
    if (mandando.current) return
    mandando.current = true
    setError(''); setGuardando(true)
    let motivo: string | null
    if (fijo && crearSerie) {
      motivo = await crearSerie({ recursoId: unidad.id, clienteNombre: persona.nombre, telefono: persona.telefono, dia: nDia, inicio: hora, fin: hora + largo, desde: fechasPara(hora)[0], ...(hasta ? { hasta } : {}), ...(acordado !== null ? { precio: acordado } : {}) })
    } else {
      const senaYa = sena > 0 && yaPago
      motivo = await onReservar({
        id: idNuevo('n'), unidadId: unidad.id, clienteId: persona.id, creada: HOY, fecha: dia, inicio: hora, fin: hora + largo, extras, total: precio, sena, senaPagada: senaYa, saldoPagado: false, estado: sena > 0 && !senaYa ? 'pendiente' : 'confirmada',
        ...(senaYa ? { pagoMetodo: metodo } : {}), ...(acordado !== null ? { precioAcordado: true } : {}), nota: nota?.trim() || undefined,
      }, persona)
    }
    mandando.current = false
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }

  const cuandoTxt = hora === null ? '' : `${fijo ? `Todos los ${diasPlural(nDia)}` : fechaCorta(dia).replace(/^./, c => c.toUpperCase())}, ${hhmm(hora)} a ${hhmm(hora + largo)}`
  const hastaTxt = repite === 'siempre' ? 'hasta que lo terminen' : `hasta el ${fechaCorta(hasta ?? dia)}`
  const hecho = (p: Paso, contenido: ReactNode) => <Hecho onCambiar={() => setAbierto(p)}>{contenido}</Hecho>
  return (
    <Modal titulo={fijo ? 'Nuevo turno fijo' : 'Nueva reserva'} onCerrar={onCerrar} ancho={520} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal onClick={() => void agendar()} disabled={guardando || !sirve || !persona || abierto !== null} aria-busy={guardando}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : fijo ? `Agendar los ${diasPlural(nDia)}` : sirve ? `Agendar por ${pesos(precio)}` : 'Agendar'}</BotonFinal>
    </>}>
      <Facil>
        {paso !== 'cuando' ? hecho('cuando', <>{cuandoTxt}{fijo && <small><Repeat size={13} aria-hidden style={{ display: 'inline', verticalAlign: -2 }} /> {hastaTxt}</small>}</>) : (
          <section>
            <h3>¿Cuándo?</h3>
            <Semana dia={dia} onDia={f => { setDia(f); setHora(null); setAbierto('cuando') }} hay={hayElDia} />
            {crearSerie && <>
              <div className="aln-dos" role="group" aria-label="¿Se repite?">
                <button type="button" className="aln-medio" aria-pressed={!fijo} onClick={() => setRepite('no')}>Solo ese día</button>
                <button type="button" className="aln-medio" aria-pressed={fijo} onClick={() => { if (!fijo) setRepite('siempre') }}>Todos los {diasPlural(nDia)}</button>
              </div>
              {fijo && (
                <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginTop: 8 }} role="group" aria-label="¿Hasta cuándo?">
                  <button type="button" className="aln-medio" aria-pressed={repite === 'siempre'} onClick={() => setRepite('siempre')}>Sin fin</button>
                  <button type="button" className="aln-medio" aria-pressed={repite === 'mes'} onClick={() => setRepite('mes')}>Este mes<small>{cuenta(fechasDeSerie({ dia: nDia, desde: dia, hasta: finDeMes(dia) }, HOY).length, 'vez', 'veces')}</small></button>
                  <button type="button" className="aln-medio" aria-pressed={repite === 'fecha'} onClick={() => setRepite('fecha')}>Hasta…</button>
                </div>
              )}
              {repite === 'fecha' && <div style={{ marginTop: 8 }}><Campo label="La última vez" type="date" value={hastaCuando} min={dia} onChange={v => { if (v) setHastaCuando(v) }} /></div>}
            </>}
            <h4>¿A qué hora?</h4>
            {horas.length === 0 ? <p className="aln-guia">Ese día está cerrado.</p> : (
              <div className="car-horas" role="group" aria-label="A qué hora">
                {horas.map(h => { const x = enHora(h); const una = unidades.length === 1; return <button key={h} type="button" aria-pressed={hora === h} disabled={!x.algo} onClick={() => elegirHora(h)}>{hhmm(h)}<small>{!x.algo ? 'nada' : !x.enteras ? `${x.mejor} de ${fechasPara(h).length}` : una ? 'libre' : cuenta(x.enteras, 'libre', 'libres')}</small></button> })}
              </div>
            )}
            {fijo && <p className="aln-guia" style={{ marginTop: 0 }}>«6 de 8»: libre seis de las próximas ocho semanas.</p>}
          </section>
        )}

        {hora !== null && paso !== 'cuando' && (paso !== 'cual' && unidad ? hecho('cual', <>{unidad.nombre}<small>{duracionTxt(largo)}{estado && estado.tomadas.length > 0 ? ` · menos el ${estado.tomadas.map(fechaCorta).join(' y el ')}` : ''}</small></>) : paso === 'cual' && (
          <section>
            <h3>¿Cuál?</h3>
            {topeDeTurnos > 1 && <div className="aln-medios" style={{ marginBottom: 12, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="group" aria-label="Cuánto tiempo">{Array.from({ length: Math.min(3, topeDeTurnos) }, (_, i) => <button key={i} type="button" className="aln-medio" aria-pressed={turnos === i + 1} onClick={() => { setTurnos(i + 1); setAcordado(pre.acordado ?? null); setAbierto('cual') }}>{duracionTxt(negocio.duracionMin * (i + 1))}</button>)}</div>}
            <ul className="aln-lista">{unidades.map(u => {
              const x = mirar(u.id, hora)
              const p = precioTurnosSeguidos(u.tarifaHora, negocio.duracionMin, turnos, nDia, hora, negocio.reglasPrecio).final
              return <li key={u.id}><button type="button" className="aln-op" style={{ paddingLeft: 14 }} disabled={!x.libres.length} onClick={() => { setUnidadId(u.id); setAcordado(pre.acordado ?? null); setAbierto(null); setError('') }}><span>{u.nombre}<small>{!x.libres.length ? 'Ocupada a esa hora' : !fijo ? u.detalle : x.tomadas.length ? `No se puede el ${x.tomadas.map(fechaCorta).join(', el ')}` : `Libre ${x.libres.length === 1 ? 'esa vez' : `las ${x.libres.length} veces`}`}</small></span><strong>{pesos(p)}</strong></button></li>
            })}</ul>
          </section>
        ))}

        {sirve && (paso === 'quien' || paso === 'plata') && (paso === 'plata' && persona ? <>{hecho('quien', <>{persona.nombre}{persona.telefono && <small>{persona.telefono}</small>}</>)}<AvisoDeCliente id={persona.id} /></> : (
          <section><h3>¿Para quién?</h3><ElegirPersona clientes={clientes} reservas={reservas} onElegir={c => { setPersona(c); setAbierto(null); setError('') }} /></section>
        ))}

        {paso === 'plata' && (
          <section>
            <h3>¿Cuánto?</h3>
            {!fijo && negocio.extras.length > 0 && <div className="aln-medios" style={{ marginBottom: 14 }} role="group" aria-label="Extras">{negocio.extras.map(e => { const on = extras.includes(e.id); return <button key={e.id} type="button" className="aln-medio" aria-pressed={on} onClick={() => { setExtras(on ? extras.filter(x => x !== e.id) : [...extras, e.id]); setAcordado(pre.acordado ?? null) }}>{e.nombre}<small>{pesos(e.precio)}</small></button> })}</div>}
            <p className="aln-total"><span>{fijo ? 'Cada vez' : 'Total'}</span><b>{pesos(precio)}</b></p>
            {cambiaPrecio ? <CampoNumero label={fijo ? 'El precio de cada vez' : 'El precio que arreglaron'} plata valor={precio} onValor={setAcordado} ayuda={`Con tus precios serían ${pesos(deLista + conExtras)}.`} /> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15 }} onClick={() => setCambiaPrecio(true)}>Arreglamos otro precio</button>}
            {fijo && <p className="aln-guia" style={{ marginTop: 0 }}>{repite === 'siempre' ? `Se agendan ${cuenta(veces, 'vez', 'veces')} y después se van sumando solas. Terminalo cuando quieras.` : `${cuenta(veces, 'vez', 'veces')}: ${pesos(precio * veces)} en total.`} Podés cobrar cada turno o el mes entero desde su reserva.</p>}
            {sena > 0 && <>
              <div className="aln-dos" style={{ marginTop: 14 }} role="group" aria-label="La seña">
                <button type="button" className="aln-medio" aria-pressed={!yaPago} onClick={() => setYaPago(false)}>Falta la seña<small>{pesos(sena)}</small></button>
                <button type="button" className="aln-medio" aria-pressed={yaPago} onClick={() => setYaPago(true)}>Ya la pagó<small>queda confirmada</small></button>
              </div>
              {yaPago && <ElegirMetodo titulo="¿Cómo la pagó?" valor={metodo} onChange={setMetodo} />}
            </>}
            {!fijo && (nota !== null ? <div style={{ marginTop: 14 }}><Area label="Nota" value={nota} onChange={setNota} maxLength={300} /></div> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, marginTop: 6 }} onClick={() => setNota('')}><Plus size={16} aria-hidden /> Agregar una nota</button>)}
          </section>
        )}
      </Facil>
    </Modal>
  )
}
