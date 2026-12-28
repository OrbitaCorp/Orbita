// Fidelidad: cada tantas visitas (o noches), un premio. Las visitas se cuentan
// solas; el premio lo aplica el dueño en la reserva que quiera, y ahí baja el
// precio. Las cuentas están en datos/fidelidad.ts.
import { useState } from 'react'
import { CalendarDays, Check, Gift, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { fechaCorta } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { HOY, pagadoDe, type CambioReserva, type NegocioAlquiler, type Reserva } from '../../datos'
import { fidelidadDe, personaDe, premioTxt, rebajaDe, unidadesTxt, usosDelPremio, valorDelPremio, type Persona, type ReglaDeFidelidad } from '../../datos/fidelidad'
import { deTipo } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { BotonFinal, Facil, Pregunta } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Botones, VentanaRegla, dondeYCuando, quienDe, reservasVigentes, type PropsModulo } from './comunes'

/** El precio nuevo de una reserva, con lo que ya pagó intacto. Si con eso quedó paga la seña (o no hay nada que cobrar), se confirma. */
export function cambioDePrecio(r: Reserva, total: number): CambioReserva {
  const pagado = pagadoDe(r)
  const sena = r.total > 0 ? Math.min(total, Math.round((r.sena * total) / r.total)) : r.sena
  return {
    total, precioAcordado: true, sena, pagado, senaPagada: sena > 0 && pagado >= sena, saldoPagado: pagado >= total,
    ...(r.entrada && r.salida ? { unidadId: r.unidadId, entrada: r.entrada, salida: r.salida } : {}),
    ...(r.estado === 'pendiente' && pagado >= sena ? { estado: 'confirmada' as const } : {}),
  }
}

/** Las reservas de esa persona donde se puede usar: por venir, sin otro premio y con algo por pagar. */
export function dondeUsarlo(p: Persona, reservas: Reserva[], conPremio: Set<string | undefined>): Reserva[] {
  return reservasVigentes(reservas).filter(r => p.ids.includes(r.clienteId) && r.estado !== 'completada' && !conPremio.has(r.id) && pagadoDe(r) < r.total)
}

export function mensajeDeFidelidad(n: Pick<NegocioAlquiler, 'nombre' | 'tipo'>, regla: ReglaDeFidelidad, p: Pick<Persona, 'nombre' | 'premios' | 'lleva'>): string {
  const hola = `Hola ${p.nombre.split(' ')[0]}, te escribimos de ${n.nombre}.`
  return p.premios > 0 ? `${hola} Ya juntaste ${unidadesTxt(regla, regla.cada)}: tenés ${premioTxt(regla, n.tipo)} para tu próxima reserva. ¡Gracias por volver!`
    : `${hola} Llevás ${unidadesTxt(regla, p.lleva)}: con ${regla.cada - p.lleva} más tenés ${premioTxt(regla, n.tipo)}. ¡Te esperamos!`
}

function Usar({ negocio, reservas, clientes, regla, persona: p, opciones, inicial, crear, onCambiarReserva, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'clientes' | 'crear' | 'onCambiarReserva'> & { regla: ReglaDeFidelidad; persona: Persona; opciones: Reserva[]; inicial?: string; onCerrar: () => void }) {
  // Arranca en la primera donde el premio entra entero: con una seña ya puesta, descontaría menos.
  const [id, setId] = useState(opciones.some(r => r.id === inicial) ? inicial! : (opciones.find(r => rebajaDe(regla, negocio, r) === valorDelPremio(regla, negocio, r)) ?? opciones[0])?.id ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const r = reservas.find(x => x.id === id)
  const rebaja = r ? rebajaDe(regla, negocio, r) : 0
  const vale = r ? valorDelPremio(regla, negocio, r) : 0
  const usar = async () => {
    if (!r) return
    setError(''); setGuardando(true)
    // Primero se anota: hay uno solo por reserva, así dos toques no bajan el precio dos veces.
    const noAnoto = await crear({ tipo: 'premio', reservaId: r.id, datos: { clienteId: p.id, clienteNombre: p.nombre, descuento: rebaja, usos: usosDelPremio(p.saldo, regla.cada) } })
    if (noAnoto) { setGuardando(false); setError(noAnoto); return }
    const noBajo = await onCambiarReserva(r.id, cambioDePrecio(r, r.total - rebaja), 'Premio aplicado')
    if (noBajo) { setGuardando(false); setError(`El premio quedó anotado, pero el precio no bajó: ${noBajo} Quitalo en «Premios usados» y probá de nuevo.`); return }
    onCerrar()
  }
  return (
    <Modal titulo={`Premio de ${p.nombre}`} bajada={`Juntó ${unidadesTxt(regla, p.junto)}: le toca ${premioTxt(regla, negocio.tipo)}.`} ancho={500} onCerrar={onCerrar} pie={r
      ? <BotonFinal onClick={() => void usar()} disabled={guardando || rebaja <= 0}>{guardando ? 'Guardando…' : `Descontarle ${pesos(rebaja)}`}</BotonFinal>
      : <button type="button" className="rv-btn" style={{ flex: '1 1 100%', minHeight: 52, borderRadius: 14, fontSize: 16 }} onClick={onCerrar}>Cerrar</button>}>
      {!r ? <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45 }}>No tiene ninguna reserva por venir donde usarlo. Cuando haga la próxima, volvé acá y aplicalo.</p> : (
        <Facil>
          <h3>¿En qué reserva?</h3>
          <ul className="aln-lista">{opciones.slice(0, 6).map(x => <li key={x.id}><button type="button" className="aln-op" style={{ paddingLeft: 14, ...(x.id === id ? { borderColor: 'var(--color-primary)', background: 'var(--color-primary-bg)' } : {}) }} aria-pressed={x.id === id} onClick={() => setId(x.id)}><span>{dondeYCuando(negocio, x)}{pagadoDe(x) > 0 && <small>Ya pagó {pesos(pagadoDe(x))}</small>}</span><strong>{pesos(x.total)}</strong></button></li>)}</ul>
          <p className="aln-total"><span>{quienDe(r, clientes)} paga</span><b><s>{pesos(r.total)}</s>{pesos(r.total - rebaja)}</b></p>
          {rebaja < vale && <Nota tono="aviso"><span>El premio acá vale {pesos(vale)}, pero solo faltaba pagar {pesos(rebaja)}. Usalo en otra reserva, o devolvele vos los {pesos(vale - rebaja)} que quedan.</span></Nota>}
          {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
        </Facil>
      )}
    </Modal>
  )
}

const DE_A = 20
const CSS = `
  /* La tarjeta de sellos de siempre: un casillero por visita y el último es el premio. */
  .fid { max-width: 900px; }
  .fid-lista { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 12px; }
  .fid-tarjeta { display: flex; flex-direction: column; border-radius: 20px; background: var(--color-bg); padding: 16px; }
  .fid-tarjeta[data-listo='true'] { background: #0F6E46; color: #D8F7E7; }
  .fid-cab { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; } .fid-cab b { font-size: 18px; letter-spacing: -0.02em; color: var(--color-text); overflow-wrap: anywhere; } .fid-cab span { flex-shrink: 0; font-size: 14.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .fid-tarjeta[data-listo='true'] .fid-cab b { color: #FFFFFF; }
  .fid-sellos { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 14px 0; }
  .fid-sellos i { aspect-ratio: 1; max-height: 50px; width: 100%; max-width: 50px; margin: 0 auto; border-radius: 50%; display: grid; place-items: center; border: 2px dashed var(--color-border-strong); color: var(--color-muted); }
  .fid-sellos i[data-puesto='true'] { border: 0; background: #8FE8C6; color: #0B4A31; transform: rotate(-9deg); } .fid-sellos i[data-puesto='true']:nth-child(even) { transform: rotate(7deg); }
  .fid-tarjeta[data-listo='true'] .fid-sellos i { background: #FFFFFF; color: #0F6E46; border: 0; }
  .fid-barra { height: 14px; margin: 18px 0; border-radius: 7px; background: var(--color-surface-alt); overflow: hidden; } .fid-barra i { display: block; height: 100%; background: #35B07D; }
  .fid-pie { display: flex; gap: 8px; margin-top: auto; } .fid-pie .rv-btn { flex: 1; min-height: 48px; border-radius: 13px; font-size: 15.5px; } .fid-pie a.rv-btn:not(:only-child) { flex: 0 0 52px; padding: 0; }
  .fid-tarjeta[data-listo='true'] .rv-btn { border: 0; background: #FFFFFF; color: #0B4A31; } .fid-tarjeta[data-listo='true'] a.rv-btn { background: rgba(255,255,255,0.2); color: #FFFFFF; }
`
/** Los casilleros de la tarjeta. Con más de diez se dibuja una barra: veinte círculos no se cuentan de un vistazo. */
function Sellos({ lleva, cada }: { lleva: number; cada: number }) {
  if (cada > 10) return <div className="fid-barra" aria-hidden><i style={{ width: `${(lleva / cada) * 100}%` }} /></div>
  return <div className="fid-sellos" aria-hidden>{Array.from({ length: cada }, (_, i) => <i key={i} data-puesto={i < lleva}>{i === cada - 1 ? <Gift size={22} /> : i < lleva ? <Check size={21} strokeWidth={3} /> : null}</i>)}</div>
}

export default function Fidelidad({ negocio, reservas, clientes, modulo, registros, reservaInicial, personas = [], crear, borrar, onConfigurar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const guardada = fidelidadDe(negocio)
  const [v, setV] = useState<ReglaDeFidelidad | null>(null)
  const [usando, setUsando] = useState<string | null>(null)
  const [quitando, setQuitando] = useState<string | null>(null)
  const [hasta, setHasta] = useState(DE_A)
  const estadia = negocio.tipo === 'estadia'
  const premios = deTipo(registros, 'premio')
  const conPremio = new Set(premios.map(p => p.reservaId))
  const primero = reservaInicial ? personaDe(personas, reservas.find(r => r.id === reservaInicial)?.clienteId ?? '')?.id : undefined
  const juntando = personas.filter(p => p.junto > 0 || p.id === primero).sort((a, b) => Number(b.id === primero) - Number(a.id === primero) || b.premios - a.premios || b.lleva - a.lleva || a.nombre.localeCompare(b.nombre))
  const abierta = juntando.find(p => p.id === usando)
  const listos = personas.filter(p => p.premios > 0).length
  const quitar = async (id: string) => {
    const p = premios.find(x => x.id === id)
    if (!p || (await borrar(p))) return
    const r = reservas.find(x => x.id === p.reservaId)
    if (r && (r.estado === 'pendiente' || r.estado === 'confirmada')) await onCambiarReserva(r.id, { ...cambioDePrecio(r, r.total + p.datos.descuento), estado: r.estado }, 'Premio quitado: el precio volvió a ser el de antes')
  }
  const frase = (r: ReglaDeFidelidad) => `Cada ${unidadesTxt(r, r.cada)}, ${premioTxt(r, negocio.tipo)}.`
  const usados = [...premios].reverse().slice(0, 30)
  const aQuitar = premios.find(p => p.id === quitando)
  const suReserva = aQuitar && reservas.find(r => r.id === aQuitar.reservaId)
  const sePuedeQuitar = !!suReserva && (suReserva.estado === 'pendiente' || suReserva.estado === 'confirmada')
  return (
    <div className="rv-pagina res fid"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={<><b>{frase(guardada)}</b> Se cuenta solo; el premio lo das vos.</>}><span className="rv-sr">{modulo.label}: </span>{listos ? `${listos === 1 ? '1 persona ganó' : `${listos} personas ganaron`} su premio` : juntando.length ? `${juntando.length === 1 ? '1 persona viene' : `${juntando.length} personas vienen`} juntando` : 'Premiá al que vuelve'}</Titular>
      <button type="button" className="rv-btn" style={{ minHeight: 48, borderRadius: 14, marginBottom: 18 }} onClick={() => setV(guardada)}><Pencil size={17} aria-hidden /> Cambiar la regla</button>
      {juntando.length === 0 ? <Vacio titulo="Todavía nadie" texto="Cuando alguien venga por primera vez, aparece acá." /> : (
        <ul className="fid-lista">{juntando.slice(0, hasta).map(p => {
          const wa = linkWhatsApp(p.telefono, mensajeDeFidelidad(negocio, guardada, p))
          const listo = p.premios > 0
          return (
            <li key={p.id} className="fid-tarjeta" data-listo={listo}>
              <div className="fid-cab"><b>{p.nombre}</b><span>{listo ? (p.premios === 1 ? '¡Completa!' : `${p.premios} premios`) : `${p.lleva} de ${guardada.cada}${guardada.cuenta === 'noches' ? ' noches' : ''}`}</span></div>
              <Sellos lleva={listo ? guardada.cada : p.lleva} cada={guardada.cada} />
              <div className="fid-pie">
                {listo && <button type="button" className="rv-btn" onClick={() => setUsando(p.id)} aria-label={`Darle el premio a ${p.nombre}`}><Gift size={18} aria-hidden /> Darle el premio</button>}
                {wa && <a className="rv-btn" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Contarle a ${p.nombre} por WhatsApp`}><MessageCircle size={18} aria-hidden />{!listo && ' Contarle cuánto falta'}</a>}
              </div>
            </li>
          )
        })}</ul>
      )}
      {juntando.length > hasta && <button type="button" className="rv-btn res-grande" style={{ marginTop: 12 }} onClick={() => setHasta(hasta + DE_A)}>Ver más ({juntando.length - hasta})</button>}
      {usados.length > 0 && <>
        <h2>Ya regalaste {pesos(premios.reduce((s, p) => s + p.datos.descuento, 0))}</h2>
        <ul className="res-lista">{usados.map(p => {
          const r = reservas.find(x => x.id === p.reservaId)
          const volvio = r?.estado === 'cancelada' && !r.noVino
          return <li key={p.id} className="res-persona"><button type="button" onClick={() => setQuitando(p.id)} aria-label={`El premio de ${p.datos.clienteNombre}`}><span><b>{p.datos.clienteNombre}</b><small>{r ? dondeYCuando(negocio, r) : `Usado el ${fechaCorta(p.creado.slice(0, 10) || HOY)}`}{volvio ? '. Se canceló: sus visitas vuelven a contar' : ''}</small></span></button><small style={{ paddingRight: 6 }}>−{pesos(p.datos.descuento)}</small></li>
        })}</ul>
      </>}
      {v && (
        <VentanaRegla titulo="La regla" resumen={frase(v)} onCerrar={() => setV(null)} onGuardar={async () => (await onConfigurar?.({ fidelidad: v }, 'Regla guardada')) ?? null}>
          {estadia && <Botones titulo="¿Qué se cuenta?" columnas={2} valor={v.cuenta} onChange={cuenta => setV({ ...v, cuenta })} opciones={[{ id: 'reservas', label: 'Cada estadía' }, { id: 'noches', label: 'Cada noche' }]} />}
          <CampoNumero label={v.cuenta === 'noches' ? '¿Cada cuántas noches?' : '¿Cada cuántas visitas?'} valor={v.cada} min={2} onValor={n => setV({ ...v, cada: Math.min(100, n) })} />
          <Botones titulo="¿Cuál es el premio?" columnas={2} valor={v.premio} onChange={premio => setV({ ...v, premio })} opciones={[{ id: 'gratis', label: estadia ? 'Una noche gratis' : 'Un turno gratis' }, { id: 'descuento', label: 'Un descuento' }]} />
          {v.premio === 'descuento' && <CampoNumero label="¿De cuánto? (%)" valor={v.pct} min={1} onValor={n => setV({ ...v, pct: Math.min(100, n) })} />}
          <Botones titulo="¿Cuánto tiempo vale cada visita?" columnas={4} valor={v.meses} onChange={meses => setV({ ...v, meses })} opciones={MESES_QUE_VALE} />
          <p className="aln-guia">Vale también para lo que ya juntaron. No suman las canceladas, las que no vinieron ni la reserva donde se usa el premio.</p>
        </VentanaRegla>
      )}
      {aQuitar && <Pregunta titulo={`El premio de ${aQuitar.datos.clienteNombre}`} texto={`${pesos(aQuitar.datos.descuento)} menos en ${suReserva ? dondeYCuando(negocio, suReserva) : 'una reserva anterior'}.`} volver="Cerrar" onVolver={() => setQuitando(null)} respuestas={[
        ...(suReserva ? [{ label: 'Ver la reserva', Icon: CalendarDays, onElegir: () => onVerReserva(suReserva.id) }] : []),
        ...(sePuedeQuitar ? [{ label: 'Quitar el premio', detalle: 'El precio vuelve a subir y recupera sus visitas.', peligro: true, Icon: Trash2, onElegir: () => { setQuitando(null); void quitar(aQuitar.id) } }] : []),
      ]} />}
      {abierta && <Usar negocio={negocio} reservas={reservas} clientes={clientes} regla={guardada} persona={abierta} opciones={dondeUsarlo(abierta, reservas, conPremio)} inicial={reservaInicial} crear={crear} onCambiarReserva={onCambiarReserva} onCerrar={() => setUsando(null)} />}
    </div>
  )
}

const MESES_QUE_VALE = [{ id: 3, label: '3 meses' }, { id: 6, label: '6 meses' }, { id: 12, label: '1 año' }, { id: 24, label: '2 años' }]
