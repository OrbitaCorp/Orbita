// La membresía por mes, vista por la persona: elegir un plan y pedirlo, pagarlo como el negocio cobra (alias, efectivo
// o Mercado Pago si lo tiene), y después ver cuántos turnos le quedan y hasta cuándo vale. La activa el negocio cuando
// anota el pago; solo con Mercado Pago queda activa sola.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader } from '@/design-system/components/Loader'
import { mostrador, type MiMembresia } from '@/lib/reservasApi/turnos'
import { SITUACION_TXT, deQueEs, diaCorto, pideCobro, quedanTxt } from '@/modules/turnos/datos/membresias'
import { pesos } from '@/modules/turnos/datos'
import { CSS_MEMBRESIAS, PlanTarjeta } from '../MembresiasSitio'
import { useRuta } from '../piezas'
import { BotonCarga } from '../reserva/piezas'
import { Aviso, EnEspera, Identificarse, QuienEs, mensajeDe, usePedido, type Ctx } from './piezas'

interface Props extends Ctx {
  /** El plan que ya eligió en la portada (?plan=). */
  planDelLink: string | null
  /** De vuelta de Mercado Pago: el pago por confirmar, o null si volvió sin pagar. */
  vuelta: { pedido: string; pago: string | null } | null
  alTerminarVuelta: () => void
}

export function Membresia(c: Props) {
  const { slug, t, rubro, pagina, memoria, recordar, mio, releer, planDelLink, vuelta, alTerminarVuelta } = c
  const ruta = useRuta()
  const m = pagina.membresias
  const olvidar = useCallback(() => recordar({ membresia: undefined }), [recordar])
  const token = vuelta?.pedido ?? memoria.membresia ?? mio?.pedidos.find(p => p.tipo === 'MEMBRESIA')?.token
  const [pedido, setPedido] = usePedido(slug, token, olvidar)
  const [elegido, setElegido] = useState<string | null>(planDelLink)
  const [entrando, setEntrando] = useState(!!memoria.entrar && !memoria.sesion)
  const [ocupado, setOcupado] = useState<'pedir' | 'pagar' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  // De vuelta de Mercado Pago: lo confirma la API con Mercado Pago, no lo que diga la dirección.
  const [vueltaPedido, vueltaPago] = [vuelta?.pedido ?? null, vuelta?.pago ?? null]
  useEffect(() => {
    if (!vueltaPedido) return
    recordar({ membresia: vueltaPedido })
    alTerminarVuelta()
    // Sin corte al desmontar: la dirección ya se limpió y una segunda pasada del efecto no lo repetiría.
    const listo = vueltaPago ? mostrador(slug).confirmarPago(vueltaPedido, vueltaPago) : mostrador(slug).pedido(vueltaPedido)
    listo.then(
      p => { setPedido(p); if (p.estado !== 'ACEPTADO') setAviso(vueltaPago ? 'Estamos confirmando tu pago con Mercado Pago. En unos minutos queda activa: no hace falta pagar de nuevo.' : 'No se completó el pago. Podés intentarlo de nuevo.') },
      () => setAviso('No pudimos confirmar el pago todavía. Si lo hiciste, en unos minutos aparece acá.'),
    )
  }, [vueltaPedido, vueltaPago, slug, recordar, alTerminarVuelta, setPedido])

  const aceptado = pedido?.estado === 'ACEPTADO'
  useEffect(() => { if (aceptado) releer() }, [aceptado, releer])

  if (!m) return <Aviso>Por ahora este negocio no ofrece membresías.</Aviso>
  if ((memoria.sesion && !mio) || (token && !pedido)) return <div role="status" aria-label="Abriendo tu membresía"><Loader /></div>

  const pedir = async (planId: string, quien: { sesion?: string; nombre?: string; telefono?: string; email?: string }) => {
    const p = await mostrador(slug).membresia({ ...quien, planId })
    setPedido(p); setAviso(null); recordar({ membresia: p.token })
    window.scrollTo({ top: 0 })
  }
  const conSesion = async (planId: string) => {
    setOcupado('pedir'); setError(null)
    try { await pedir(planId, { sesion: memoria.sesion }) } catch (e) { setError(mensajeDe(e, 'No pudimos pedirla. Probá de nuevo.')) } finally { setOcupado(null) }
  }
  const quiere = (planId: string) => { if (memoria.sesion) void conSesion(planId); else { setElegido(planId); window.scrollTo({ top: 0 }) } }
  const mia = mio?.membresia && mio.membresia.situacion !== 'CANCELADA' ? mio.membresia : null

  if (pedido?.estado === 'PENDIENTE') {
    const plan = m.planes.find(p => p.nombre === pedido.que)
    const pagar = async () => {
      setOcupado('pagar'); setError(null)
      try { window.location.href = (await mostrador(slug).pagar(pedido.token)).url } catch (e) { setError(mensajeDe(e, 'No pudimos abrir Mercado Pago. Probá de nuevo.')); setOcupado(null) }
    }
    return (
      <>
        {aviso && <Aviso>{aviso}</Aviso>}
        <EnEspera slug={slug} pedido={pedido} titulo={`${pedido.que ?? 'Tu membresía'}: falta el pago`} cancelar="Ya no la quiero" onCancelado={() => { setPedido(null); olvidar(); setElegido(null); releer() }}>
          {plan && plan.precio > 0 && <p><b>{pesos(plan.precio)}</b> por mes.</p>}
          <p style={{ whiteSpace: 'pre-line' }}>{m.comoPagar || 'Arreglá el pago con el negocio, como te quede cómodo.'}</p>
          <p>Cuando lo reciban, queda activa.</p>
        </EnEspera>
        {m.mercadoPago && plan && plan.precio > 0 && (
          <BotonCarga cargando={ocupado === 'pagar'} textoCargando="Abriendo Mercado Pago…" disabled={!!ocupado} className="tur-btn--ancho" onClick={() => void pagar()}>Pagar con Mercado Pago</BotonCarga>
        )}
        {error && <Aviso malo>{error}</Aviso>}
        {mia && <LaMia m={mia} servicios={m.servicios} />}
      </>
    )
  }

  const arriba = (
    <>
      <style>{CSS_MEMBRESIAS}</style>
      {aviso && !aceptado && <Aviso>{aviso}</Aviso>}
      {aceptado && <Aviso>Tu membresía {pedido?.que ?? ''} está activa. Reservá con el mismo celular y el turno te sale incluido.</Aviso>}
      {pedido?.estado === 'RECHAZADO' && !mia && <Aviso malo>El negocio no confirmó el pedido. Escribiles y lo arreglan.</Aviso>}
      {pedido?.estado === 'VENCIDO' && <Aviso malo>El pedido venció sin que llegue el pago. Podés pedirla de nuevo.</Aviso>}
      {error && <Aviso malo>{error}</Aviso>}
    </>
  )
  const reservar = <Link href={ruta('reserva', rubro.key)} className="tur-btn tur-btn--ancho">Reservar un turno</Link>

  if (mia) {
    const puedeRenovar = pideCobro(mia.situacion) && m.planes.some(p => p.id === mia.planId)
    return (
      <>
        {arriba}
        <LaMia m={mia} servicios={m.servicios} />
        {puedeRenovar && <BotonCarga cargando={ocupado === 'pedir'} textoCargando="Un momento…" disabled={!!ocupado} className="tur-btn--ancho" onClick={() => void conSesion(mia.planId)}>{mia.precio > 0 ? `Pagar otro mes: ${pesos(mia.precio)}` : 'Renovar'}</BotonCarga>}
        {puedeRenovar ? <Link href={ruta('reserva', rubro.key)} className="tur-btn tur-btn--sec tur-btn--ancho">Reservar un turno</Link> : reservar}
      </>
    )
  }
  if (aceptado) return <>{arriba}{reservar}</>

  if (entrando && !memoria.sesion) {
    return (
      <>
        {arriba}
        <Identificarse {...c} />
        <button type="button" className="tur-enlace" onClick={() => setEntrando(false)}>Todavía no tengo: ver las membresías</button>
      </>
    )
  }

  const plan = elegido ? m.planes.find(p => p.id === elegido) : undefined
  if (plan) {
    return (
      <>
        {arriba}
        <PlanTarjeta plan={plan} servicios={m.servicios} recursos={m.recursos} nivel="h2" />
        {memoria.sesion
          ? <BotonCarga cargando={ocupado === 'pedir'} textoCargando="Un momento…" className="tur-btn--ancho" onClick={() => void conSesion(plan.id)}>Pedir la membresía</BotonCarga>
          : (
            <div className="tumo-bloque">
              <h2 className="tur-h tumo-sub">Tus datos</h2>
              <QuienEs boton="Pedir la membresía" conEmail enviar={q => pedir(plan.id, q)} />
            </div>
          )}
        {m.planes.length > 1 && <button type="button" className="tur-enlace" onClick={() => setElegido(null)}>Ver las otras</button>}
      </>
    )
  }

  return (
    <>
      {arriba}
      {mio && <Aviso>Todavía no tenés una membresía en {t.nombre}.</Aviso>}
      <div className="tumb-lista" style={{ marginTop: 0 }}>
        {m.planes.map(p => (
          <PlanTarjeta key={p.id} plan={p} servicios={m.servicios} recursos={m.recursos} nivel="h2">
            <button type="button" className="tur-btn tur-btn--chico tur-btn--ancho" style={{ marginTop: 14 }} disabled={!!ocupado} onClick={() => quiere(p.id)} aria-label={`Quiero la membresía ${p.nombre}`}>Quiero esta</button>
          </PlanTarjeta>
        ))}
      </div>
      {!memoria.sesion && <button type="button" className="tur-enlace" onClick={() => setEntrando(true)}>Ya tengo una: ver cómo viene</button>}
    </>
  )
}

/** La que ya tiene: qué le queda este mes y hasta cuándo vale. */
function LaMia({ m, servicios }: { m: MiMembresia; servicios: { id: string; nombre: string }[] }) {
  const hasta = !m.hasta ? '' : m.situacion === 'VENCIDA' || m.situacion === 'EN_GRACIA' ? `Venció el ${diaCorto(m.hasta)}` : `Vale hasta el ${diaCorto(m.hasta)}`
  return (
    <div className="tumo-bloque">
      <h2 className="tur-h tumo-sub">{m.plan}</h2>
      <p className="tumo-txt">{[SITUACION_TXT[m.situacion].replace('le vale', 'te vale'), hasta].filter(Boolean).join('. ')}.</p>
      {!!m.uso?.renglones.length && (
        <ul className="tumo-uso">
          {m.uso.renglones.map(u => (
            <li key={u.renglon}>
              <span>{deQueEs(u.servicios, servicios)}</span>
              <b className="tur-num">{quedanTxt(u)}</b>
              {u.quedan !== null && u.total > 0 && <span className="tumo-barra" aria-hidden><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, u.quedan / u.total))})` }} /></span>}
            </li>
          ))}
        </ul>
      )}
      {(m.descuento > 0 || m.beneficios) && <p className="tumo-txt">{[m.descuento ? `${m.descuento}% menos en lo demás` : '', m.beneficios].filter(Boolean).join('. ')}</p>}
    </div>
  )
}
