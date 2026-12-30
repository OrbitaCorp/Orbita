// Bloquear un día (canchas y salones) o un rango de fechas (alojamiento): un
// feriado, un torneo, mantenimiento, uso propio o cuando se alquiló por otro
// lado. Desde ahí ese día (o esas noches) no se reserva. Lo que ya estaba
// reservado sigue en pie: se avisa, y se cancela desde la agenda si no se va
// a poder usar. Los abre la agenda (Reservas) y la sección Días bloqueados / Bloqueos.
import { useContext, useState } from 'react'
import { Ban, Receipt, Unlock } from 'lucide-react'
import { diaSemana, diasEntre, fechaCorta, fechaLarga, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { chocaRango, nochesOcupadas, salidaMaxima } from '@/lib/reservas/estadia'
import { pesos } from '@/lib/reservas/precio'
import { HOY, bloqueoEn, capital, cuenta, esMensual, palabrasDe, rangosOcupados, todasLasUnidades, unidadesDe, type Bloqueo, type IngresoExterno, type NegocioAlquiler, type Propiedad, type Reserva } from '../datos'
import { CalendarioDia, CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Modal, Nota } from '@/design-system/reservas/piezas'
import { AccesosDeReserva } from './modulos/accesos'
import { BotonFinal, ElegirLlaves, ElegirMotivo, Facil, Pregunta } from './facil'

/** Id para lo que se bloquea. Se llama solo desde handlers: Date.now no va en el render. */
const idNuevo = (prefijo: string) => `${prefijo}${Date.now().toString(36)}`

/** Un día de una cancha o de un salón (o de todos). Devuelve un bloqueo por unidad. */
export function BloquearDia({ negocio, reservas, unidadInicial, onCerrar, onBloqueos }: { negocio: NegocioAlquiler; reservas: Reserva[]; unidadInicial?: string; onCerrar: () => void; onBloqueos: (b: Bloqueo[]) => void }) {
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const varias = unidades.length > 1
  const [unidad, setUnidad] = useState(unidadInicial ?? (varias ? 'todas' : unidades[0]?.id ?? ''))
  const [dia, setDia] = useState<ISO | null>(null)
  const [mes, setMes] = useState<ISO>(HOY)
  const [motivo, setMotivo] = useState(negocio.tipo === 'cancha' ? 'Mantenimiento' : 'Cerrado')
  const ids = unidad === 'todas' ? unidades.map(u => u.id) : [unidad]
  const yaBloqueado = (f: ISO) => ids.every(id => bloqueoEn(negocio, id, f))
  const enPie = dia ? reservas.filter(r => r.estado !== 'cancelada' && r.fecha === dia && ids.includes(r.unidadId)).length : 0
  const que = unidad === 'todas' ? todasLasUnidades(palabras) : unidades.find(u => u.id === unidad)?.nombre ?? ''
  const bloquear = () => {
    if (!dia) return
    const base = idNuevo('bl')
    onBloqueos(ids.filter(id => !bloqueoEn(negocio, id, dia)).map((id, i) => ({ id: `${base}${i}`, unidadId: id, desde: dia, hasta: sumarDias(dia, 1), motivo: motivo.trim() || 'Bloqueado', origen: 'dueno' as const })))
  }
  return (
    <Modal titulo="Bloquear un día" bajada="Ese día no se va a poder reservar." onCerrar={onCerrar} pie={<BotonFinal disabled={!dia} onClick={bloquear}><Ban size={18} aria-hidden /> {dia ? `Bloquear el ${fechaCorta(dia)}` : 'Elegí el día'}</BotonFinal>}>
      <Facil>
        <CalendarioDia mes={mes} onMes={setMes} hoy={HOY} elegido={dia} onElegir={setDia} minMes={HOY}
          estadoDe={f => {
            const cerrado = f < HOY || !negocio.apertura.dias.includes(diaSemana(f))
            const ya = !cerrado && yaBloqueado(f)
            return { deshabilitado: cerrado || ya, ocupado: ya, aria: ya ? 'ya está bloqueado' : cerrado ? 'cerrado' : undefined }
          }} />
        {varias && (
          <div role="group" aria-label="Qué se bloquea">
            <h4>¿Qué se bloquea?</h4>
            <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              {[{ id: 'todas', nombre: capital(todasLasUnidades(palabras)) }, ...unidades].map(u => <button key={u.id} type="button" className="aln-medio" aria-pressed={unidad === u.id} onClick={() => { setUnidad(u.id); setDia(null) }}>{u.nombre}</button>)}
            </div>
          </div>
        )}
        <ElegirMotivo opciones={negocio.tipo === 'cancha' ? ['Mantenimiento', 'Torneo', 'Feriado'] : ['Cerrado', 'Evento propio', 'Feriado']} valor={motivo} onChange={setMotivo} />
        {enPie > 0 && <Nota tono="aviso">Ese día ya hay {cuenta(enPie, 'reserva', 'reservas')}: {enPie === 1 ? 'sigue en pie. Si no se va a poder usar, cancelala' : 'siguen en pie. Si no se va a poder usar, cancelalas'} desde la agenda.</Nota>}
        <p className="aln-guia" style={{ marginTop: 0 }}>{dia ? `Se bloquea ${que} el ${fechaLarga(dia).toLowerCase()}.` : 'Los tachados ya están bloqueados.'}</p>
      </Facil>
    </Modal>
  )
}

/** Un rango de fechas de una o de varias propiedades (noches, o días de un alquiler por mes). */
export function BloquearFechas({ negocio, reservas, propiedadInicial, onCerrar, onBloqueos }: { negocio: NegocioAlquiler; reservas: Reserva[]; propiedadInicial?: string; onCerrar: () => void; onBloqueos: (b: Bloqueo[]) => void }) {
  const palabras = palabrasDe(negocio)
  const todas = negocio.propiedades
  const [ids, setIds] = useState<string[]>(propiedadInicial ? [propiedadInicial] : todas.length === 1 ? [todas[0].id] : [])
  const [rango, setRango] = useState<Rango>({ entrada: null, salida: null })
  const [mes, setMes] = useState<ISO>(HOY)
  const [motivo, setMotivo] = useState('Mantenimiento')
  const { entrada, salida } = rango
  // Un día se puede elegir si le sirve a alguna: después se ofrecen solo las que están libres todo el rango.
  const ocupadas = todas.map(p => rangosOcupados(negocio, reservas, p.id))
  const tomadas = ocupadas.map(nochesOcupadas)
  const libre = (p: Propiedad) => !entrada || !salida || !chocaRango(entrada, salida, ocupadas[todas.indexOf(p)])
  const elegidas = todas.filter(p => ids.includes(p.id) && libre(p))
  const bloquear = () => {
    if (!entrada || !salida) return
    const base = idNuevo('bl')
    onBloqueos(elegidas.map((p, i) => ({ id: `${base}${i}`, unidadId: p.id, desde: entrada, hasta: salida, motivo: motivo.trim() || 'Bloqueado', origen: 'dueno' as const })))
  }
  const libres = todas.filter(libre)
  return (
    <Modal titulo="Bloquear fechas" bajada="Nadie va a poder reservar esas noches." onCerrar={onCerrar} pie={<BotonFinal disabled={!entrada || !salida || !elegidas.length} onClick={bloquear}><Ban size={18} aria-hidden /> {!entrada || !salida ? 'Elegí las fechas' : !elegidas.length ? 'Elegí cuál se bloquea' : `Bloquear ${elegidas.length === 1 ? elegidas[0].nombre : cuenta(elegidas.length, palabras.unidad, palabras.unidades)}`}</BotonFinal>}>
      <Facil>
        <h3>{entrada && salida ? rangoTxt(entrada, salida) : entrada ? `Desde el ${fechaCorta(entrada)}, ¿hasta cuándo?` : '¿Desde cuándo?'}</h3>
        <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} rango={rango} onRango={setRango} minMes={HOY} estadoDe={f => ({ deshabilitado: f < HOY, ocupado: tomadas.every(t => t.has(f)) })}
          salidaMaxima={e => ocupadas.map((o, i) => salidaMaxima(e, o, esMensual(todas[i]) ? 400 : 60)).filter((x): x is ISO => !!x).sort().at(-1) ?? null} />
        {todas.length > 1 && <>
          <ElegirLlaves titulo="¿Cuáles?" propiedades={todas.map((p, i) => ({ p, i }))} elegidas={elegidas.map(p => p.id)} onTocar={id => setIds(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])} motivoDe={p => (libre(p) ? null : 'ocupada')} />
          {libres.length > 2 && <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, alignSelf: 'flex-start' }} onClick={() => setIds(elegidas.length === libres.length ? [] : libres.map(p => p.id))}>{elegidas.length === libres.length ? 'Ninguna' : 'Todas las libres'}</button>}
        </>}
        <ElegirMotivo opciones={['Mantenimiento', 'La uso yo', 'Alquilada por otro lado']} valor={motivo} onChange={setMotivo} />
      </Facil>
    </Modal>
  )
}

/** Unas fechas bloqueadas, abiertas desde el calendario: las del dueño se quitan acá; las de un calendario externo, desconectándolo. `estadia`: si se importaron sus ganancias, quién fue y cuánto pagó Airbnb. */
export function ModalBloqueo({ bloqueo, unidad, estadia, onCerrar, onQuitar }: { bloqueo: Bloqueo; unidad?: string; estadia?: IngresoExterno; onCerrar: () => void; onQuitar: (id: string) => void }) {
  const { onIr } = useContext(AccesosDeReserva)
  if (bloqueo.inquilino) {
    return <Pregunta titulo={bloqueo.inquilino} volver="Cerrar" onVolver={onCerrar} texto={<>{unidad && <b style={{ color: 'var(--color-text)' }}>{unidad}. </b>}Alquilada por mes desde el {fechaCorta(bloqueo.desde)}{diasEntre(HOY, bloqueo.hasta) > 1500 ? ', sin fecha de fin' : ` hasta el ${fechaCorta(bloqueo.hasta)}`}.</>}
      respuestas={[{ label: 'Ver sus pagos', detalle: 'Cobrar el mes, cambiar el precio o terminar el alquiler.', Icon: Receipt, onElegir: () => { onCerrar(); onIr('contratos', '') } }]} />
  }
  const mio = bloqueo.origen === 'dueno'
  const afuera = !mio && bloqueo.externoTipo !== 'CERRADO'
  return (
    <Pregunta titulo={rangoTxt(bloqueo.desde, bloqueo.hasta)} volver="Cerrar" onVolver={onCerrar}
      texto={<>{unidad && <b style={{ color: 'var(--color-text)' }}>{unidad}. </b>}{mio ? `${bloqueo.motivo}. Lo bloqueaste vos: nadie puede reservar esas fechas.` : afuera ? 'Reservada en otro calendario. Los datos del huésped están allá.' : 'Cerrada desde otro calendario.'}
        {estadia && <><br />{estadia.huesped ? <>Huésped: <b>{estadia.huesped}</b>. </> : null}Airbnb pagó <b className="rv-num">{estadia.moneda === 'ARS' ? pesos(estadia.neto) : `${estadia.moneda} ${estadia.neto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`}</b>, ya sin la comisión.</>}
        {!mio && <><br />Se quita desconectando ese calendario.</>}</>}
      respuestas={mio ? [{ label: 'Quitar el bloqueo', detalle: 'Esas fechas quedan libres para reservar.', peligro: true, Icon: Unlock, onElegir: () => { onQuitar(bloqueo.id); onCerrar() } }] : []} />
  )
}
