// La ficha de una reserva: lo que se abre al tocarla desde cualquier lado.
// Arriba, el pasaje (qué, de cuándo a cuándo, en qué está) en el color de su
// estado; después, quién es, la plata con su botón de cobrar y el resto. Abajo
// queda un solo botón: lo que toca hacer ahora. Lo que no se deshace (cancelar,
// no vino) va al final y pregunta en una ventana aparte, con lo que pasa en
// cada respuesta.
import { useContext, useState } from 'react'
import { ArrowRight, Ban, CalendarRange, Check, Lock, Megaphone, MessageCircle, Phone, Repeat, Undo2, UserX, Wallet } from 'lucide-react'
import { MESES, fechaCorta, fechaLarga, hhmm } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, capital, codigoDe, cuenta, duracionEstadiaTxt, estadoDe, fechaDeReserva, festejaCumples, pagadoDe, palabrasDe, preguntaDelEvento, salonDe, tituloEvento, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../datos'
import { momentoTxt } from '../datos/origen/mapear'
import { linkLlamar, linkWhatsApp } from '../datos/textos'
import { MoverReserva, RegistrarPago, cambioPorPago, type Cambiar } from './CambiosReserva'
import { BotonFinal, Facil, MEDIOS, Pregunta } from './facil'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { AccesosDeReserva } from './modulos/accesos'
import { ChipsDeCliente } from './modulos/situacion'
import { yaEmpezo } from './yaEmpezo'

const CSS = `
  .alf-cab { position: relative; padding: 16px 64px 18px 18px; background: #12275A; color: #FFFFFF; }
  .alf-cab[data-tono='pendiente'] { background: #FFC83D; color: #2E1D00; }
  .alf-cab[data-tono='completada'] { background: var(--color-surface-alt); color: var(--color-text); }
  .alf-cab[data-tono='cancelada'] { background: var(--color-error-bg); color: var(--chip-error-fg); }
  .alf-donde { display: flex; align-items: center; gap: 12px; font-size: 18px; line-height: 1.2; font-weight: 700; letter-spacing: -0.015em; }
  .alf-donde small { display: block; font-size: 14px; font-weight: 600; letter-spacing: 0; margin-top: 2px; }
  .alf-viaje { display: grid; grid-template-columns: auto minmax(20px, 1fr) auto; align-items: end; gap: 10px; margin: 16px -46px 0 0; }
  .alf-viaje > div { font-size: 13.5px; line-height: 1.3; }
  .alf-viaje b { display: block; font-size: 23px; line-height: 1.1; letter-spacing: -0.035em; white-space: nowrap; }
  /* El tramo entre una fecha y la otra: la línea con cuánto dura encima. */
  .alf-tramo { text-align: center; font-weight: 600; padding-bottom: 5px; border-bottom: 3px dotted currentColor; margin-bottom: 9px; }
  .alf-cuando { margin: 14px 0 0; font-size: 23px; line-height: 1.1; font-weight: 700; letter-spacing: -0.035em; }
  .alf-persona { display: flex; align-items: center; gap: 8px; }
  .alf-persona > div { flex: 1; min-width: 0; }
  .alf-persona b { display: block; font-size: 21px; line-height: 1.15; letter-spacing: -0.02em; color: var(--color-text); overflow-wrap: anywhere; }
  .alf-persona small { display: block; font-size: 14px; color: var(--color-body); margin: 2px 0 4px; overflow-wrap: anywhere; }
  .alf-nota { margin: 0; padding: 10px 12px; border-radius: 12px; background: var(--color-surface-alt); font-size: 15px; line-height: 1.4; color: var(--color-text); overflow-wrap: anywhere; }
  .alf-plata { border-radius: 16px; background: var(--color-surface); border: 1px solid var(--color-border); padding: 14px; }
  .alf-plata > div:first-child { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .alf-plata span { font-size: 14px; color: var(--color-body); }
  .alf-plata strong { display: block; font-size: 28px; line-height: 1.05; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; color: var(--color-text); }
  .alf-plata .rv-btn { min-height: 50px; font-size: 16px; padding: 0 20px; border-radius: 12px; }
  .alf-barra { height: 10px; border-radius: 5px; background: #FFC83D; overflow: hidden; margin: 12px 0 8px; }
  .alf-barra i { display: block; height: 100%; background: #15935D; }
  .alf-datos { margin: 0; font-size: 15px; line-height: 1.5; color: var(--color-body); }
  .alf-datos dl { margin: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; }
  .alf-datos dt { color: var(--color-body); }
  .alf-datos dd { margin: 0; text-align: right; font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .alf-mas { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  .alf-mas .rv-btn { min-height: 52px; justify-content: flex-start; padding: 6px 12px; white-space: normal; text-align: left; line-height: 1.2; border-radius: 12px; }
  .alf-mas .rv-btn svg { flex-shrink: 0; color: var(--color-muted); }
  .alf-final { display: flex; flex-wrap: wrap; gap: 0 20px; border-top: 1px solid var(--color-border); padding-top: 4px; }
  .alf-final button { appearance: none; border: 0; background: none; font: inherit; font-size: 15px; font-weight: 600; color: var(--chip-error-fg); min-height: 46px; padding: 0; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; border-radius: 6px; }
  .alf-final button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
`

export function Detalle({ negocio, reservas, reserva: r, cliente, onCerrar, onCambiar }: { negocio: NegocioAlquiler; reservas: Reserva[]; reserva: Reserva; cliente?: Cliente; onCerrar: () => void; onCambiar: Cambiar }) {
  const modulos = useContext(AccesosDeReserva)
  const [ventana, setVentana] = useState<null | 'pago' | 'mes' | 'mover' | 'cancelar' | 'novino' | 'realizada' | 'liberado'>(null)
  const u = unidadPorId(negocio, r.unidadId)
  const i = negocio.propiedades.findIndex(p => p.id === r.unidadId)
  const prop = negocio.propiedades[i]
  const mensual = !!r.meses
  const estadia = !!r.entrada && !!r.salida
  const pagado = pagadoDe(r)
  /** Lo que falta cobrar, sea seña o saldo. */
  const saldo = Math.max(0, r.total - pagado)
  const activa = r.estado === 'pendiente' || r.estado === 'confirmada'
  const ev = r.evento
  const paquete = negocio.tipo === 'bloque' ? salonDe(negocio, r.unidadId)?.paquetes.find(p => p.id === r.paqueteId) : undefined
  const extras = negocio.extras.filter(e => r.extras.includes(e.id))
  const notas = ev?.notas ?? r.nota
  const quien = cliente?.nombre ?? palabrasDe(negocio).cliente
  const dia = r.fecha ? fechaLarga(r.fecha) : ''
  const cuando = estadia ? `${fechaCorta(r.entrada!)} al ${fechaCorta(r.salida!)}` : r.fecha ? `${dia}, ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}` : ''
  const que = mensual ? 'el contrato' : ev ? 'el evento' : 'la reserva'
  const veces = reservas.filter(x => x.clienteId === r.clienteId && x.id !== r.id && x.estado !== 'cancelada' && fechaDeReserva(x) < fechaDeReserva(r)).length
  // Si es de un turno fijo: lo que falta cobrar de los suyos en ese mes, que es como se suele pagar.
  const fijas = modulos.serieDe?.(r.id) ?? []
  const delMes = fijas.length ? reservas.filter(x => fijas.includes(x.id) && x.estado !== 'cancelada' && x.fecha?.slice(0, 7) === r.fecha?.slice(0, 7) && x.total > pagadoDe(x)) : []
  const totalMes = delMes.reduce((s, x) => s + x.total - pagadoDe(x), 0)
  const mesTxt = r.fecha ? MESES[Number(r.fecha.slice(5, 7)) - 1] : ''
  const senaFalta = Math.max(0, r.sena - pagado)
  const empezo = yaEmpezo(negocio, r)
  /** Ya es hora de cerrarla: el día en que se van, o cuando empezó lo que dura unas horas. */
  const tocaCerrar = r.estado === 'confirmada' && empezo && (!estadia || r.salida! <= HOY)
  const cierre = mensual ? 'Terminar contrato' : estadia ? 'Ya se fue' : 'Marcar realizada'

  const hacer = (cambio: Parameters<Cambiar>[1], aviso: string) => { void onCambiar(r.id, cambio, aviso); onCerrar() }
  const realizar = (metodo: MetodoDePago | null) => hacer({ estado: 'completada', ...(metodo ? { saldoPagado: true, pagado: r.total, pagoMetodo: metodo } : {}) }, mensual ? 'Contrato terminado.' : metodo || !saldo ? 'Marcada como realizada.' : `Marcada como realizada. El saldo de ${pesos(saldo)} sigue en "Por cobrar".`)
  // Cancelada con tiempo, ese lugar todavía se puede vender: se pregunta ahí mismo.
  const alCancelar = (cambio: Parameters<Cambiar>[1], aviso: string) => {
    if (!modulos.onOfrecer || mensual || ev || empezo) { hacer(cambio, aviso); return }
    void onCambiar(r.id, cambio, aviso).then(motivo => (motivo === null ? setVentana('liberado') : setVentana(null)))
  }
  const cancelar = (mantenerSena?: boolean) => alCancelar({ estado: 'cancelada', ...(mantenerSena !== undefined ? { mantenerSena } : {}) }, mantenerSena === undefined ? 'Reserva cancelada. El lugar quedó libre.' : mantenerSena ? 'Reserva cancelada, sin devolución. El lugar quedó libre.' : `Reserva cancelada. Acordate de devolver ${pesos(pagado)}: Órbita no hace la transferencia.`)
  const cerrar = () => (saldo > 0 && !mensual ? setVentana('realizada') : realizar(null))

  if (ventana === 'pago') return <RegistrarPago reserva={r} quien={`${quien} · ${cuando}`} onCerrar={() => setVentana(null)} onCambiar={onCambiar} />
  if (ventana === 'mover') return <MoverReserva negocio={negocio} reservas={reservas} reserva={r} quien={quien} onCerrar={() => setVentana(null)} onCambiar={onCambiar} />
  if (ventana === 'mes') {
    // De a una: cada turno queda pagado en su ficha. Si una falla, las anteriores ya están y se ve cuánto falta.
    const cobrarMes = async (m: MetodoDePago) => { setVentana(null); for (const [k, x] of delMes.entries()) if (await onCambiar(x.id, cambioPorPago(x, x.total - pagadoDe(x), m), k === delMes.length - 1 ? `${capital(mesTxt)} cobrado: ${pesos(totalMes)}` : undefined)) return }
    return <Pregunta titulo={`¿Te pagó los ${pesos(totalMes)}?`} texto={`Los ${cuenta(delMes.length, 'turno', 'turnos')} de ${mesTxt} que faltan: ${delMes.map(x => fechaCorta(x.fecha!)).join(', ')}.`} volver="Volver" onVolver={() => setVentana(null)}
      respuestas={MEDIOS.map(m => ({ label: m.id === 'OTRO' ? 'De otra forma' : m.label, Icon: m.Icon, onElegir: () => void cobrarMes(m.id) }))} />
  }
  if (ventana === 'liberado') {
    return <Pregunta titulo="Quedó libre. ¿Se lo ofrecés a otros?" texto={`Te armamos la lista de quiénes pueden querer ${estadia ? 'esas noches' : 'ese horario'}, con el mensaje escrito.`} volver="Ahora no" onVolver={onCerrar}
      respuestas={[{ label: 'Sí, ver a quién', detalle: 'Con descuento, si querés.', Icon: Megaphone, /* Sin cerrar antes: cerrar también cambia la dirección y le ganaba a esta. */ onElegir: () => modulos.onOfrecer?.(r.id) }]} />
  }
  if (ventana === 'cancelar') {
    return <Pregunta titulo={`¿Cancelar ${que} de ${quien}?`} onVolver={() => setVentana(null)} texto={`${fijas.length ? `Se cancela solo el ${fechaCorta(r.fecha!)}: los demás turnos siguen. ` : ''}El lugar queda libre y no se puede deshacer.${cliente?.email ? ' Le avisamos por email.' : ''}${pagado > 0 ? ` Ya pagó ${pesos(pagado)}: ¿qué hacés con esa plata?` : ''}`}
      respuestas={pagado > 0 ? [
        { label: `Se la devuelvo`, detalle: `Le transferís vos los ${pesos(pagado)}: Órbita no mueve la plata.`, peligro: true, Icon: Undo2, onElegir: () => cancelar(false) },
        { label: 'Me la quedo', detalle: 'Cancelar sin devolver, según tus reglas.', peligro: true, Icon: Wallet, onElegir: () => cancelar(true) },
      ] : [{ label: 'Sí, cancelar', detalle: 'No tiene pagos.', peligro: true, Icon: Ban, onElegir: () => cancelar() }]} />
  }
  if (ventana === 'novino') {
    return <Pregunta titulo={`¿${quien} no vino?`} onVolver={() => setVentana(null)} texto={`Se le anota una falta. No se puede deshacer, pero después podés perdonarla.${pagado > 0 ? ` Lo que pagó (${pesos(pagado)}) queda anotado.` : ''}`}
      respuestas={[{ label: 'Sí, no vino', peligro: true, Icon: UserX, onElegir: () => hacer({ estado: 'cancelada', noVino: true }, 'Falta anotada') }]} />
  }
  if (ventana === 'realizada') {
    return <Pregunta titulo={`¿Te pagó los ${pesos(saldo)}?`} texto="Es lo que faltaba. Tocá cómo te pagó y queda todo cerrado." volver="Volver" onVolver={() => setVentana(null)}
      respuestas={[...MEDIOS.map(m => ({ label: m.id === 'OTRO' ? 'Sí, de otra forma' : `Sí, ${m.id === 'EFECTIVO' ? 'en efectivo' : m.id === 'MERCADOPAGO' ? 'por Mercado Pago' : `con ${m.label.toLowerCase()}`}`, onElegir: () => realizar(m.id) })), { label: 'No, todavía me debe', detalle: 'La reserva se cierra y el saldo queda por cobrar.', onElegir: () => realizar(null) }]} />
  }

  const wa = cliente?.telefono ? linkWhatsApp(cliente.telefono, `Hola ${cliente.nombre.split(' ')[0]}, te escribimos de ${negocio.nombre} por tu ${ev ? 'evento' : 'reserva'} (${cuando}).`) : null
  const llamar = cliente?.telefono ? linkLlamar(cliente.telefono) : null
  const estado = r.estado === 'pendiente' ? 'Falta la seña' : r.estado === 'completada' ? 'Terminada' : estadoDe(r).label
  const datos: [string, string][] = [
    ...(ev ? [[preguntaDelEvento(negocio).ficha, ev.agasajado || '—'], ...(ev.edad || festejaCumples(negocio) ? [['Edad', ev.edad ? `${ev.edad} años` : '—']] : []), ['Invitados', paquete ? `${ev.invitados} (el paquete es hasta ${paquete.hastaInvitados})` : String(ev.invitados)]] as [string, string][] : []),
    ...(paquete ? [['Paquete', `${paquete.nombre} · ${pesos(paquete.precio)}`]] as [string, string][] : []),
    ...(r.huespedes ? [['Personas', String(r.huespedes)]] as [string, string][] : []),
    ...(extras.length ? [['Extras', extras.map(e => `${e.nombre} (${pesos(e.precio)})`).join(', ')]] as [string, string][] : []),
    ...(r.deposito ? [['Depósito', `${pesos(r.deposito)} · ${r.depositoRegistrado ? 'registrado' : 'pendiente'}`]] as [string, string][] : []),
    ['Reservó el', fechaCorta(r.creada)],
    ['Código', codigoDe(r)],
  ]
  return (
    <Modal titulo={ev ? tituloEvento(ev) : `${u?.nombre ?? negocio.nombre}, ${cuando}`} onCerrar={onCerrar} ancho={520}
      cabecera={
        <div className="alf-cab" data-tono={r.estado}>
          <style>{CSS}</style>
          <div className="alf-donde">{prop && <Llavero i={i} sigla={siglaDeUnidad(prop.nombre)} size={42} />}<span>{ev ? tituloEvento(ev) : u?.nombre ?? negocio.nombre}<small>{ev && u ? `${u.nombre} · ${estado}` : estado}</small></span></div>
          {estadia ? (
            <div className="alf-viaje">
              <div>Llega{prop ? ` desde las ${hhmm(prop.checkIn)}` : ''}<b>{capital(fechaCorta(r.entrada!))}</b></div>
              <div className="alf-tramo">{duracionEstadiaTxt(r)}</div>
              <div style={{ textAlign: 'right' }}>Se va{prop ? ` a las ${hhmm(prop.checkOut)}` : ''}<b>{capital(fechaCorta(r.salida!))}</b></div>
            </div>
          ) : r.fecha && <p className="alf-cuando">{capital(fechaCorta(r.fecha))}, {hhmm(r.inicio ?? 0)} a {hhmm(r.fin ?? 0)}</p>}
        </div>
      }
      pie={r.estado === 'pendiente' ? <BotonFinal plata onClick={() => setVentana('pago')}><Wallet size={19} aria-hidden /> {senaFalta > 0 ? `Cobrar la seña de ${pesos(senaFalta)}` : 'Registrar un pago'}</BotonFinal>
        : tocaCerrar ? <BotonFinal onClick={cerrar}><Check size={19} aria-hidden /> {cierre}</BotonFinal> : undefined}>
      <Facil>
        <div className="alf-persona">
          <div><b>{cliente?.nombre ?? '—'}</b><small>{[cliente?.telefono, cliente?.email, veces ? `ya vino ${cuenta(veces, 'vez', 'veces')}` : ''].filter(Boolean).join(' · ')}</small><ChipsDeCliente id={r.clienteId} /></div>
          {llamar && <a className="rv-btn rv-btn--icono" href={llamar} aria-label={`Llamar a ${quien}`}><Phone size={19} aria-hidden /></a>}
          {wa && <a className="rv-btn rv-btn--icono" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${quien} por WhatsApp`}><MessageCircle size={20} aria-hidden /></a>}
        </div>
        {(cliente?.nota || notas) && <p className="alf-nota">{[cliente?.nota, notas].filter((x, k, l) => x && l.indexOf(x) === k).join('. ')}</p>}
        <section className="alf-plata" aria-label="Pagos">
          <div>
            {r.estado === 'cancelada' ? <span>{pagado > 0 ? 'Había pagado' : 'No tenía pagos'}<strong>{pesos(pagado)}</strong></span>
              : saldo > 0 ? <span>Falta cobrar{mensual ? ', mes a mes' : ''}<strong>{pesos(saldo)}</strong></span> : <span>Pagada entera<strong>{pesos(r.total)}</strong></span>}
            {r.estado === 'confirmada' && saldo > 0 && <button type="button" className="rv-btn aln-plata" onClick={() => setVentana('pago')}>Cobrar</button>}
          </div>
          {r.estado !== 'cancelada' && saldo > 0 && <>
            <div className="alf-barra" role="img" aria-label={`Pagó ${pesos(pagado)} de ${pesos(r.total)}`}><i style={{ width: `${r.total ? (pagado / r.total) * 100 : 0}%` }} /></div>
            <span>{pagado > 0 ? `Pagó ${pesos(pagado)} de ${pesos(r.total)}${r.pagoMetodo ? `, ${(METODOS_DE_PAGO.find(m => m.id === r.pagoMetodo)?.label ?? '').toLowerCase()}` : ''}` : `Todavía no pagó nada de ${pesos(r.total)}`}</span>
          </>}
          {r.seLibera && r.estado === 'pendiente' && <><br /><span>Si no cobrás la seña, se libera sola el {momentoTxt(r.seLibera)}.</span></>}
        </section>
        {delMes.length > 1 && <button type="button" className="rv-btn aln-plata" style={{ minHeight: 52, fontSize: 16, borderRadius: 14 }} onClick={() => setVentana('mes')}>Cobrar todo {mesTxt}: {pesos(totalMes)}</button>}
        <div className="alf-datos"><dl>{datos.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}</dl></div>
        {(activa || (r.estado !== 'cancelada' && modulos.accesos.length > 0)) && (
          <div className="alf-mas">
            {activa && negocio.tipo === 'estadia' && !mensual && <button type="button" className="rv-btn" onClick={() => setVentana('mover')}><CalendarRange size={19} aria-hidden /> Cambiar fechas o precio</button>}
            {r.estado === 'confirmada' && r.deposito && !r.depositoRegistrado && !modulos.accesos.some(m => m.id === 'entrega') ? <button type="button" className="rv-btn" onClick={() => void onCambiar(r.id, { depositoRegistrado: true }, `Depósito de ${pesos(r.deposito ?? 0)} registrado.`)}><Lock size={19} aria-hidden /> Registrar depósito</button> : null}
            {fijas.length > 0 && <button type="button" className="rv-btn" onClick={() => modulos.onIr('fijos', r.id)}><Repeat size={19} aria-hidden /> Todos sus turnos</button>}
            {r.estado !== 'cancelada' && modulos.accesos.map(m => <button key={m.id} type="button" className="rv-btn" onClick={() => modulos.onIr(m.id, r.id)}><m.Icon size={19} aria-hidden /> {m.label}</button>)}
            {r.estado === 'confirmada' && empezo && !tocaCerrar && <button type="button" className="rv-btn" onClick={cerrar}><ArrowRight size={19} aria-hidden /> {mensual ? cierre : 'Se fue antes'}</button>}
          </div>
        )}
        {activa && (
          <div className="alf-final">
            <button type="button" onClick={() => setVentana('cancelar')}><Ban size={17} aria-hidden /> {fijas.length ? 'Este día no viene' : `Cancelar ${mensual ? 'contrato' : ev ? 'evento' : 'reserva'}`}</button>
            {modulos.conFaltas && r.estado === 'confirmada' && !mensual && empezo && <button type="button" onClick={() => setVentana('novino')}><UserX size={17} aria-hidden /> No vino</button>}
          </div>
        )}
      </Facil>
    </Modal>
  )
}
