// Configuración → Suscripción de un negocio de Turnos real: su plan (Independiente,
// Equipo o Centro), el Avanzado, cuánto sale todo, cambiarlo y pagarlo con
// débito automático.
//
// Son dos decisiones separadas: cuántos son (el plan) y si Órbita trabaja por
// ellos (el Avanzado, que se suma a cualquier plan y en Centro ya viene). En la
// prueba gratis está todo prendido, y la tarjeta del Avanzado muestra lo que ya
// hizo (mensajes que contestó Orbi, turnos que sacó) para decidir con eso.
//
// Lo que no es de Turnos (Base / Avanzado, semestral y anual, códigos y campañas)
// no aparece: un negocio de Turnos paga por mes el precio de su plan en el grupo
// de su rubro, más el Avanzado si lo sumó (SubscriptionsService.turnosDe en la API). El débito se autoriza en
// Mercado Pago con el mismo botón que la tienda (activatePlan) y vuelve a
// /onboarding/plan-activado.
//
// Los límites de cada plan (agendas y cuentas del equipo) y del Avanzado los pone
// la API (subscriptions/limites-turnos.ts). Acá se muestra lo que usa contra el
// plan elegido y, si no entra, qué sobra: pagar o bajar a ese plan lo pide la API.
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import {
  ApiError, panelActivatePlan, panelCambiarPlanDeTurnos, panelCancelBusiness, panelGetBusiness, panelReactivateFromCancellation, panelGetResultadosDelAvanzado, panelGetSubscription, panelGetSubscriptionPayments,
  type ApiSubscription, type ApiSubscriptionPayment,
} from '@/lib/api'
import { CORTESIA_VENTANA_PAGO_DIAS } from '@/lib/cortesia'
import { PlanesTurnos } from '@/modules/turnos/datos/PlanesTurnos'
import { AGENDAS_POR_PLAN, GRUPOS_TURNOS, NOMBRE_PLAN, PRECIOS_TURNOS_POR_DEFECTO, agendasTxt, avanzadoIncluido, avanzadoPorPlan, fraseDeResultados, preciosDelAvanzado, sumaDelAvanzado, type PlanTurnos, type PreciosTurnos, type ResultadosAvanzado } from '@/modules/turnos/datos/planes'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { SkeletonVista } from '@/design-system/reservas/skeleton'
import { Boton, Chip, SecCard } from './ui'

const fmt = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)
const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : '')

type Estado = 'prueba' | 'activo' | 'vencido' | 'cancelado'

function estadoDe(sub: ApiSubscription): Estado {
  if (sub.status === 'CANCELLED') return 'cancelado'
  const vencido = new Date(sub.currentPeriodEnd ?? 0).getTime() <= Date.now()
  if (sub.origin === 'PAID' && sub.planActive && !vencido) return 'activo'
  if (sub.origin === 'COMP' && !vencido) return 'prueba'
  return 'vencido'
}

/**
 * El Avanzado: qué trae en este rubro, cuánto suma, qué hizo hasta ahora y el botón para sumarlo o sacarlo. Sin efectos:
 * se prueba dibujándola.
 */
export function TarjetaAvanzado({ rubro, plan, contratado, precio, estado, resultados, guardando, onCambiar }: {
  rubro: RubroTurnos
  plan: PlanTurnos
  contratado: boolean
  precio: number
  estado: Estado
  resultados: ResultadosAvanzado | null
  guardando: boolean
  onCambiar: (on: boolean) => void
}) {
  const incluido = avanzadoIncluido(plan)
  const enPrueba = estado === 'prueba'
  const frase = fraseDeResultados(resultados)
  const chip = incluido ? <Chip tono="ok">Incluido en Centro</Chip>
    : contratado ? <Chip tono={estado === 'activo' ? 'ok' : 'primario'}>{estado === 'activo' ? 'Activo' : 'Elegido'}</Chip>
      : enPrueba ? <Chip>Solo en la prueba</Chip> : undefined
  return (
    <SecCard titulo="Avanzado" badge={chip}
      bajada={incluido ? 'Ya viene con tu plan, sin pagar aparte.' : `Se suma a cualquier plan por ${fmt(precio)} por mes.`}>
      {frase && (
        <p style={{ margin: '0 0 14px', fontSize: 15, lineHeight: 1.5, fontWeight: 600, color: 'var(--color-text)' }}>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 400, color: 'var(--color-muted)' }}>{enPrueba ? 'En tu prueba' : 'En este período'}</span>
          {frase}
        </p>
      )}
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 7, fontSize: 13.5, color: 'var(--color-body)' }}>
        {sumaDelAvanzado(rubro).map(t => (
          <li key={t} style={{ display: 'flex', gap: 8, lineHeight: 1.45 }}>
            <Check size={14} strokeWidth={2.5} aria-hidden style={{ flexShrink: 0, marginTop: 3, color: 'var(--color-muted)' }} />{t}
          </li>
        ))}
      </ul>
      {!incluido && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 16 }}>
          {contratado
            ? <Boton variant="outline" disabled={guardando} onClick={() => onCambiar(false)}>{guardando ? 'Guardando…' : 'Sacar el Avanzado'}</Boton>
            : <Boton variant="primary" disabled={guardando} onClick={() => onCambiar(true)}>{guardando ? 'Guardando…' : `Sumar por ${fmt(precio)} más`}</Boton>}
          <span className="tuc-ayuda" style={{ margin: 0, flex: '1 1 220px' }}>
            {contratado
              ? 'Si lo sacás, Orbi deja de contestar y los avisos no salen más. Lo que configuraste queda guardado.'
              : enPrueba
                ? `Hoy lo estás usando gratis. Si no lo sumás, se apaga al terminar la prueba.`
                : estado === 'activo' ? 'Lo tenés al instante y se suma en el próximo débito.' : 'Se suma cuando actives tu plan.'}
          </span>
        </div>
      )}
    </SecCard>
  )
}

export default function SuscripcionTurnos({ rubro, onPlanCambiado }: { rubro: RubroTurnos; onPlanCambiado?: () => void }) {
  const [sub, setSub] = useState<ApiSubscription | null>(null)
  const [pagos, setPagos] = useState<ApiSubscriptionPayment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [activando, setActivando] = useState(false)
  const [resultados, setResultados] = useState<ResultadosAvanzado | null>(null)
  const [avisoAvanzado, setAvisoAvanzado] = useState<string | null>(null)
  const [seBorra, setSeBorra] = useState<string | null>(null)
  const [pideBaja, setPideBaja] = useState(false)
  const [avisoBaja, setAvisoBaja] = useState<string | null>(null)

  useEffect(() => {
    // Si no se pueden contar, la tarjeta se ve igual, sin esa línea.
    panelGetResultadosDelAvanzado().then(setResultados).catch(() => undefined)
    panelGetSubscription().then(s => {
      setSub(s)
      if (s.status === 'CANCELLED') panelGetBusiness().then(b => setSeBorra(b.scheduledDeletionAt)).catch(() => undefined)
    }).catch(e => setError(e instanceof ApiError ? e.message : 'No se pudo cargar tu suscripción'))
    panelGetSubscriptionPayments(6).then(r => setPagos(r.data)).catch(() => undefined)
    // Volver con "atrás" desde Mercado Pago deja la página en caché con el botón trabado.
    const alVolver = (e: PageTransitionEvent) => { if (e.persisted) setActivando(false) }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  if (error) return <p role="alert" style={{ color: 'var(--color-error)', fontSize: 13.5 }}>{error}</p>
  if (!sub) return <SkeletonVista forma="formulario" nombre="Suscripción" />
  const turnos = sub.turnos
  if (!turnos) return <p style={{ fontSize: 13.5, color: 'var(--color-body)' }}>Este negocio no tiene un plan de Turnos.</p>

  const estado = estadoDe(sub)
  const finMs = new Date(sub.currentPeriodEnd ?? 0).getTime()
  // Igual que la API (activatePlan): una prueba se paga desde sus últimos días; lo demás, ya vencido.
  const puedeActivar = estado === 'vencido' || (estado === 'prueba' && finMs - Date.now() <= CORTESIA_VENTANA_PAGO_DIAS * 86_400_000)
  const precioActual = estado === 'activo' ? sub.amount : turnos.amount
  // PlanesTurnos lee el precio del grupo del rubro: acá son los del grupo de este negocio.
  const preciosAvanzado = avanzadoPorPlan(turnos) ?? preciosDelAvanzado(PRECIOS_TURNOS_POR_DEFECTO)
  const precioAvanzado = preciosAvanzado[turnos.plan]
  const conAvanzado = turnos.avanzado ?? false
  const sumaAvanzado = conAvanzado && !avanzadoIncluido(turnos.plan)
  const precios = { ...Object.fromEntries(GRUPOS_TURNOS.map(g => [g, turnos.precios])), avanzado: preciosAvanzado.equipo, avanzadoIndependiente: preciosAvanzado.independiente } as PreciosTurnos
  // Lo que usa contra el plan elegido (el que va a pagar, o el que paga).
  const uso = turnos.uso
  const topeAgendas = AGENDAS_POR_PLAN[turnos.plan]
  const topeCuentas = turnos.cuentasPorPlan?.[turnos.plan] ?? null
  const sobra = !!uso && (uso.agendas > topeAgendas || (topeCuentas !== null && uso.cuentas > topeCuentas))

  async function cambiarAvanzado(on: boolean) {
    if (!sub?.turnos || guardando) return
    setGuardando(true); setAvisoAvanzado(null); setAviso(null)
    try {
      const r = await panelCambiarPlanDeTurnos(sub.turnos.plan, on)
      setSub({
        ...sub,
        turnos: { ...sub.turnos, avanzado: r.avanzado, amount: r.amount, ...(r.desdeElProximoCobro ? { avanzadoVigente: r.avanzado } : {}) },
        ...(r.desdeElProximoCobro ? { amount: r.amount } : {}),
      })
      onPlanCambiado?.()
      setAvisoAvanzado(r.desdeElProximoCobro
        ? `Listo: desde el próximo débito pagás ${fmt(r.amount)} por mes.`
        : `Listo: cuando actives tu plan vas a pagar ${fmt(r.amount)} por mes.`)
    } catch (e) {
      setAvisoAvanzado(e instanceof ApiError ? e.message : 'No se pudo cambiar')
    } finally {
      setGuardando(false)
    }
  }

  async function elegir(plan: PlanTurnos) {
    if (!sub?.turnos || plan === sub.turnos.plan || guardando) return
    setGuardando(true); setAviso(null); setAvisoAvanzado(null)
    try {
      const r = await panelCambiarPlanDeTurnos(plan)
      setSub({
        ...sub,
        turnos: { ...sub.turnos, plan, amount: r.amount, ...(r.desdeElProximoCobro ? { vigente: plan, avanzadoVigente: avanzadoIncluido(plan) || conAvanzado } : {}) },
        ...(r.desdeElProximoCobro ? { amount: r.amount } : {}),
      })
      onPlanCambiado?.()
      setAviso(r.desdeElProximoCobro
        ? `Listo: ya tenés ${NOMBRE_PLAN[plan]}. Desde el próximo débito pagás ${fmt(r.amount)} por mes.`
        : `Listo: cuando actives tu plan vas a pagar ${fmt(r.amount)} por mes.${r.aviso ? ` Antes, ojo: ${r.aviso}` : ''}`)
    } catch (e) {
      setAviso(e instanceof ApiError ? e.message : 'No se pudo cambiar el plan')
    } finally {
      setGuardando(false)
    }
  }

  async function cambiarBaja(baja: boolean) {
    if (guardando) return
    setGuardando(true); setAvisoBaja(null)
    try {
      if (baja) setSeBorra((await panelCancelBusiness()).scheduledDeletionAt)
      else { await panelReactivateFromCancellation(); setSeBorra(null) }
      setPideBaja(false)
      setSub(await panelGetSubscription())
      onPlanCambiado?.()
    } catch (e) {
      setAvisoBaja(e instanceof ApiError ? e.message : 'No se pudo guardar. Probá de nuevo en un rato.')
    } finally {
      setGuardando(false)
    }
  }

  async function activar() {
    setActivando(true); setAviso(null)
    try {
      const { initPoint } = await panelActivatePlan()
      window.location.href = initPoint
    } catch (e) {
      setActivando(false)
      setAviso(e instanceof ApiError ? e.message : 'No se pudo iniciar la activación')
    }
  }

  const bajada = {
    prueba: `Gratis hasta el ${fecha(sub.currentPeriodEnd)}. Después, ${fmt(turnos.amount)} por mes con débito automático.`,
    activo: `Se renueva el ${fecha(sub.currentPeriodEnd)} con débito automático.`,
    vencido: `Tu plan venció el ${fecha(sub.currentPeriodEnd)}. Activalo para que tus clientes puedan seguir reservando.`,
    cancelado: `Diste de baja tu negocio.${seBorra ? ` Lo podés recuperar, con todo, hasta el ${fecha(seBorra)}.` : ''}`,
  }[estado]
  const chip = { prueba: <Chip tono="primario">Prueba gratis</Chip>, activo: <Chip tono="ok">Activo</Chip>, vencido: <Chip tono="aviso">Vencido</Chip>, cancelado: <Chip>Dado de baja</Chip> }[estado]

  return (
    <div className="tuc-cols">
      <div className="tuc-hoja">
      <SecCard titulo="Tu plan" badge={chip} bajada={bajada}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 220px' }}>
            <div style={{ fontSize: 13, color: 'var(--color-muted)' }}>{NOMBRE_PLAN[turnos.plan]}{sumaAvanzado ? ' + Avanzado' : ''} · {agendasTxt(rubro, turnos.plan)}</div>
            <div className="rv-num" style={{ fontSize: 30, lineHeight: 1.1, fontWeight: 700, color: 'var(--color-text)' }}>
              {fmt(precioActual)}<span style={{ fontSize: 14, color: 'var(--color-muted)', fontWeight: 500 }}>/mes</span>
            </div>
            {/* El detalle, con los precios de lista: si el débito quedó a uno anterior, no se muestra una cuenta que no cierra. */}
            {sumaAvanzado && precioActual === turnos.precios[turnos.plan] + precioAvanzado && (
              <div className="rv-num" style={{ marginTop: 4, fontSize: 13, color: 'var(--color-muted)' }}>{fmt(turnos.precios[turnos.plan])} del plan + {fmt(precioAvanzado)} del Avanzado</div>
            )}
          </div>
          {puedeActivar && (
            <Boton variant="primary" disabled={activando} onClick={activar}>{activando ? 'Abriendo Mercado Pago…' : 'Activar mi plan'}</Boton>
          )}
          {estado === 'cancelado' && <Boton variant="primary" disabled={guardando} onClick={() => void cambiarBaja(false)}>{guardando ? 'Guardando…' : 'Recuperar mi negocio'}</Boton>}
        </div>
        {uso && (
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 16, fontSize: 13, color: 'var(--color-body)' }}>
            {/* En la prueba rige Centro: esto es lo que va a incluir el plan que eligió, no lo que puede usar hoy. */}
            {estado === 'prueba' && turnos.plan !== 'centro' && <span style={{ flexBasis: '100%', color: 'var(--color-muted)' }}>Cuando lo actives, {NOMBRE_PLAN[turnos.plan]} incluye:</span>}
            <span>Agendas: <strong className="rv-num" style={{ color: 'var(--color-text)' }}>{uso.agendas} de {topeAgendas}</strong></span>
            {topeCuentas !== null && (
              <span>Cuentas del equipo: <strong className="rv-num" style={{ color: 'var(--color-text)' }}>{topeCuentas === 0 ? (uso.cuentas === 0 ? 'no incluye' : `${uso.cuentas} (no incluye)`) : `${uso.cuentas} de ${topeCuentas}`}</strong></span>
            )}
            <span>Orbi en WhatsApp: <strong style={{ color: 'var(--color-text)' }}>{avanzadoIncluido(turnos.plan) ? 'incluido' : conAvanzado ? 'con tu Avanzado' : 'con el Avanzado'}</strong></span>
          </div>
        )}
        {estado === 'prueba' && (
          <p className="tuc-ayuda" style={{ margin: '12px 0 0' }}>
            Durante la prueba tenés todo lo de Centro. {!puedeActivar && `Vas a poder activar tu plan desde ${CORTESIA_VENTANA_PAGO_DIAS} días antes de que termine.`}
          </p>
        )}
        {sobra && estado !== 'cancelado' && (
          <p role="status" style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--color-text)' }}>
            Lo que armaste no entra en {NOMBRE_PLAN[turnos.plan]}: elegí un plan más grande o desactivá las agendas y cuentas que no uses.
          </p>
        )}
      </SecCard>

      {estado !== 'cancelado' && (
        <>
          <TarjetaAvanzado rubro={rubro} plan={turnos.plan} contratado={conAvanzado} precio={precioAvanzado} estado={estado} resultados={resultados}
            guardando={guardando} onCambiar={on => { void cambiarAvanzado(on) }} />
          {avisoAvanzado && <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--color-body)' }}>{avisoAvanzado}</p>}
        </>
      )}
      </div>

      <div className="tuc-hoja">
      {estado !== 'cancelado' && (
        <SecCard titulo="Cambiar de plan" bajada={`Según cuántos atiendan. ${estado === 'activo' ? 'El plan nuevo rige ya; el monto nuevo, desde el próximo débito.' : 'Es el plan que se activa cuando pagues.'}`}>
          <PlanesTurnos rubro={rubro} precios={precios} elegido={turnos.plan} onElegir={elegir} disabled={guardando} />
          {aviso && <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--color-body)' }}>{aviso}</p>}
        </SecCard>
      )}

      <SecCard titulo="Pagos">
        {pagos.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-body)' }}>Todavía no hay cobros.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {pagos.map(p => (
              <div key={p.id} className="tuc-cobro" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderTop: '1px solid var(--color-border)', fontSize: 13.5 }}>
                <span className="rv-num" style={{ flex: 1, color: 'var(--color-body)' }}>{new Date(p.paidAt ?? p.periodStart).toLocaleDateString('es-AR')}</span>
                {p.status === 'APPROVED' ? null : p.status === 'FAILED' ? <Chip tono="aviso">Rechazado</Chip> : <Chip>Pendiente</Chip>}
                <span className="rv-num" style={{ color: 'var(--color-text)', fontWeight: 600, minWidth: 80, textAlign: 'right' }}>{fmt(p.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </SecCard>
      {estado !== 'cancelado' && (pideBaja ? (
        <SecCard titulo="¿Dar de baja tu negocio?" bajada="Se corta el débito y tu página deja de verse en el momento. Los turnos ya dados no se cancelan solos: avisales vos. Tenés 60 días para recuperarlo; después se borra todo.">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Boton variant="outline" disabled={guardando} onClick={() => setPideBaja(false)}>Volver</Boton>
            <Boton variant="danger" disabled={guardando} onClick={() => void cambiarBaja(true)}>{guardando ? 'Guardando…' : 'Sí, dar de baja'}</Boton>
          </div>
        </SecCard>
      ) : <button type="button" className="tuc-link" style={{ alignSelf: 'flex-start', color: 'var(--color-muted)' }} onClick={() => setPideBaja(true)}>Dar de baja</button>)}
      {avisoBaja && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--color-error)' }}>{avisoBaja}</p>}
      </div>
    </div>
  )
}
