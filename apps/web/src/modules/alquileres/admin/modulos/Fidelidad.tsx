// Fidelidad: cada tantas visitas (o noches), un premio. Las visitas se cuentan
// solas; el premio lo aplica el dueño en la reserva que quiera, y ahí baja el
// precio. Las cuentas están en datos/fidelidad.ts.
import { useState } from 'react'
import { Gift, MessageCircle, Trophy, Users } from 'lucide-react'
import { fechaCorta } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { BarraGuardar, Chip, Encabezado, Kpi, Modal, Nota, Seccion, Selector, Sigla, Vacio } from '@/design-system/reservas/piezas'
import { HOY, pagadoDe, rubroPorKey, type CambioReserva, type NegocioAlquiler, type Reserva } from '../../datos'
import { fidelidadDe, personaDe, premioTxt, rebajaDe, unidadesTxt, usosDelPremio, valorDelPremio, type Persona, type ReglaDeFidelidad } from '../../datos/fidelidad'
import { deTipo } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero, igual } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { dondeYCuando, quienDe, reservasVigentes, type PropsModulo } from './comunes'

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
    <Modal titulo={`Premio de ${p.nombre}`} bajada={`Juntó ${unidadesTxt(regla, p.junto)}: le toca ${premioTxt(regla, negocio.tipo)}.`} ancho={500} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
      {r && <button type="button" className="rv-btn rv-btn--primario" onClick={() => void usar()} disabled={guardando || rebaja <= 0}>{guardando ? 'Guardando…' : `Descontar ${pesos(rebaja)}`}</button>}
    </>}>
      {!r ? <p style={{ margin: 0 }}>No tiene ninguna reserva por venir donde usarlo. Cuando haga la próxima, volvé acá y aplicalo.</p> : (
        <div className="rv-pila">
          <Selector label="¿En qué reserva lo usa?" valor={id} onChange={setId} opciones={opciones.map(x => ({ id: x.id, label: `${dondeYCuando(negocio, x)} · ${pesos(x.total)}` }))} />
          <p style={{ margin: 0 }}>El total de {quienDe(r, clientes)} pasa de <b className="rv-num">{pesos(r.total)}</b> a <b className="rv-num">{pesos(r.total - rebaja)}</b>.{pagadoDe(r) > 0 ? ` Ya pagó ${pesos(pagadoDe(r))}.` : ''}</p>
          {rebaja < vale && <Nota tono="aviso"><span>El premio acá vale {pesos(vale)}, pero solo faltaba pagar {pesos(rebaja)}. Usalo en otra reserva, o devolvele vos los {pesos(vale - rebaja)} que quedan.</span></Nota>}
        </div>
      )}
    </Modal>
  )
}

const DE_A = 20

export default function Fidelidad({ negocio, reservas, clientes, modulo, registros, reservaInicial, personas = [], crear, borrar, onConfigurar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const guardada = fidelidadDe(negocio)
  const [v, setV] = useState(guardada)
  const [usando, setUsando] = useState<string | null>(null)
  const [hasta, setHasta] = useState(DE_A)
  const estadia = negocio.tipo === 'estadia'
  const premios = deTipo(registros, 'premio')
  const conPremio = new Set(premios.map(p => p.reservaId))
  const primero = reservaInicial ? personaDe(personas, reservas.find(r => r.id === reservaInicial)?.clienteId ?? '')?.id : undefined
  const juntando = personas.filter(p => p.junto > 0 || p.id === primero).sort((a, b) => Number(b.id === primero) - Number(a.id === primero) || b.premios - a.premios || b.lleva - a.lleva || a.nombre.localeCompare(b.nombre))
  const abierta = juntando.find(p => p.id === usando)
  const quitar = async (id: string) => {
    const p = premios.find(x => x.id === id)
    if (!p || (await borrar(p))) return
    const r = reservas.find(x => x.id === p.reservaId)
    if (r && (r.estado === 'pendiente' || r.estado === 'confirmada')) await onCambiarReserva(r.id, { ...cambioDePrecio(r, r.total + p.datos.descuento), estado: r.estado }, 'Premio quitado: el precio volvió a ser el de antes')
  }
  return (
    <div className="rv-pagina">
      <Encabezado rotulo={rubroPorKey(negocio.rubro).label} titulo={modulo.label} bajada={`Cada ${unidadesTxt(guardada, guardada.cada)}, ${premioTxt(guardada, negocio.tipo)}. Las visitas se cuentan solas; el premio lo aplicás vos.`} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label="Con premio listo" Icon={Gift} valor={personas.filter(p => p.premios > 0).length} nota="para usar en su próxima reserva" />
        <Kpi i={1} label="Juntando" Icon={Users} valor={personas.filter(p => p.junto > 0).length} nota={guardada.meses === 1 ? 'en el último mes' : `en los últimos ${guardada.meses} meses`} />
        <Kpi i={2} label="Premios usados" Icon={Trophy} valor={premios.length} nota={`${pesos(premios.reduce((s, p) => s + p.datos.descuento, 0))} en total`} />
      </div>
      <div className="rv-pila">
        <Seccion titulo="Quién viene juntando">
          {juntando.length === 0 ? <Vacio titulo="Todavía nadie" texto="Cuando alguien venga por primera vez, aparece acá." /> : (
            <div className="rv-lista">
              {juntando.slice(0, hasta).map(p => {
                const wa = linkWhatsApp(p.telefono, mensajeDeFidelidad(negocio, guardada, p))
                return (
                  <div key={p.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                    <Sigla nombre={p.nombre} size={32} />
                    <span className="rv-item-cuerpo" style={{ flex: '1 1 180px' }}>
                      <span className="rv-item-titulo">{p.nombre}</span>
                      <span className="rv-item-sub">Lleva {p.lleva} de {guardada.cada}{guardada.cuenta === 'noches' ? ' noches' : ''}{p.premios > 0 ? ' para el siguiente' : ''}</span>
                      <span aria-hidden style={{ display: 'block', height: 6, marginTop: 6, maxWidth: 220, borderRadius: 3, background: 'var(--color-border)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${(p.lleva / guardada.cada) * 100}%`, background: 'var(--color-primary)' }} /></span>
                    </span>
                    {p.premios > 0 && <Chip tono="ok">{p.premios === 1 ? 'Premio listo' : `${p.premios} premios listos`}</Chip>}
                    {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Avisarle a ${p.nombre} por WhatsApp`}><MessageCircle size={15} aria-hidden /> Avisarle</a>}
                    {p.premios > 0 && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setUsando(p.id)} aria-label={`Usar el premio de ${p.nombre}`}><Gift size={15} aria-hidden /> Usar premio</button>}
                  </div>
                )
              })}
            </div>
          )}
          {juntando.length > hasta && <button type="button" className="rv-btn rv-btn--sm" style={{ marginTop: 10 }} onClick={() => setHasta(hasta + DE_A)}>Ver más ({juntando.length - hasta})</button>}
        </Seccion>
        {premios.length > 0 && (
          <Seccion titulo="Premios usados">
            <div className="rv-lista">
              {[...premios].reverse().slice(0, 30).map(p => {
                const r = reservas.find(x => x.id === p.reservaId)
                const volvio = r?.estado === 'cancelada' && !r.noVino
                return (
                  <div key={p.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                    <span className="rv-item-cuerpo" style={{ flex: '1 1 180px' }}><span className="rv-item-titulo">{p.datos.clienteNombre}</span><span className="rv-item-sub">{pesos(p.datos.descuento)} menos · {r ? dondeYCuando(negocio, r) : `usado el ${fechaCorta(p.creado.slice(0, 10) || HOY)}`}{volvio ? ' · se canceló: sus visitas vuelven a contar' : ''}</span></span>
                    {r && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(r.id)}>Ver reserva</button>}
                    {r && (r.estado === 'pendiente' || r.estado === 'confirmada') && <BotonConfirmar pregunta="¿Quitar el premio? El precio vuelve a subir." onConfirmar={() => void quitar(p.id)}>Quitar</BotonConfirmar>}
                  </div>
                )
              })}
            </div>
          </Seccion>
        )}
        <Seccion titulo="Tu regla">
          <div className="rv-pila">
            <div className="rv-dos">
              <CampoNumero label={v.cuenta === 'noches' ? 'Cada cuántas noches' : 'Cada cuántas visitas'} valor={v.cada} min={2} onValor={n => setV({ ...v, cada: Math.min(100, n) })} />
              {estadia ? <Selector label="Qué se cuenta" valor={v.cuenta} onChange={cuenta => setV({ ...v, cuenta })} opciones={[{ id: 'reservas', label: 'Cada estadía, dure lo que dure' }, { id: 'noches', label: 'Cada noche' }]} />
                : <Selector label="Cuánto vale una visita" valor={v.meses} onChange={meses => setV({ ...v, meses })} opciones={MESES_QUE_VALE} />}
            </div>
            {estadia && <Selector label="Cuánto vale una visita" valor={v.meses} onChange={meses => setV({ ...v, meses })} opciones={MESES_QUE_VALE} />}
            <div className="rv-dos">
              <Selector label="El premio" valor={v.premio} onChange={premio => setV({ ...v, premio })} opciones={[{ id: 'gratis', label: estadia ? 'Una noche gratis' : 'Un turno gratis' }, { id: 'descuento', label: 'Un descuento en toda la reserva' }]} />
              {v.premio === 'descuento' && <CampoNumero label="Cuánto descuento (%)" valor={v.pct} min={1} onValor={n => setV({ ...v, pct: Math.min(100, n) })} />}
            </div>
            <Nota tono="info"><span>Las canceladas y las que no vinieron no suman, y la reserva donde se usa un premio tampoco. Si cambiás la regla, vale también para lo que ya juntaron.</span></Nota>
          </div>
        </Seccion>
      </div>
      <BarraGuardar cambiado={!igual(v, guardada)} onDescartar={() => setV(guardada)} onGuardar={() => { void onConfigurar?.({ fidelidad: v }, 'Regla guardada') }} />
      {abierta && <Usar negocio={negocio} reservas={reservas} clientes={clientes} regla={guardada} persona={abierta} opciones={dondeUsarlo(abierta, reservas, conPremio)} inicial={reservaInicial} crear={crear} onCambiarReserva={onCambiarReserva} onCerrar={() => setUsando(null)} />}
    </div>
  )
}

const MESES_QUE_VALE = [{ id: 3, label: '3 meses' }, { id: 6, label: '6 meses' }, { id: 12, label: '1 año' }, { id: 24, label: '2 años' }]
