import { useEffect, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { activarPrueba, ApiError, getActivacionDePrueba, type ActivacionDePrueba } from '@/lib/api'
import { fmtMoney } from '@/lib/utils'
import { tenantUrl } from '@/lib/tenant'
import { AGENDAS_POR_PLAN, NOMBRE_PLAN, PLANES_TURNOS, avanzadoIncluido, avanzadoPorPlan, esPlanTurnos, fraseDeResultados, montoTurnos, type PlanTurnos } from '@/modules/turnos/datos/planes'

// Pagar el plan sin iniciar sesión (docs/producto/ALTA-POR-WHATSAPP.md, Etapa 2).
//
// Llegan acá los dueños que crearon su tienda por WhatsApp (mails de vencimiento de la prueba), y desde el 14/12 cualquier
// dueño: Orbi da este link por WhatsApp si escribe "quiero pagar", y el superadmin lo copia de la ficha del negocio. Quizás nunca eligieron su contraseña, por eso no se pide sesión: el token de la URL
// es el id del negocio firmado por la API y solo deja elegir Base o Avanzado y pagar en Mercado Pago (que vuelve a
// /onboarding/plan-activado, como el botón del panel).
// Un negocio de Turnos elige entre sus tres planes (Independiente, Equipo, Centro) en vez de Base o Avanzado y, aparte, si
// se queda con el Avanzado de Turnos, con lo que le hizo durante la prueba a la vista.

type Plan = 'base' | 'avanzado' | PlanTurnos

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })

function precioDe(d: ActivacionDePrueba, plan: 'base' | 'avanzado'): { principal: string; detalle: string | null } {
  const lista = plan === 'base' ? d.precios.base : d.precios.avanzado
  if (!d.campania) return { principal: `${fmtMoney(lista)} por mes`, detalle: null }
  const meses = d.campania.meses
  return {
    principal: `${fmtMoney(plan === 'base' ? d.campania.base : d.campania.avanzado)} por mes`,
    detalle: `Los primeros ${meses} ${meses === 1 ? 'mes' : 'meses'}, mientras queden lugares. Después, ${fmtMoney(lista)}.`,
  }
}

const tarjeta: React.CSSProperties = {
  width: '100%', maxWidth: 460, padding: 32, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 16,
}
const boton: React.CSSProperties = {
  width: '100%', height: 50, borderRadius: 12, border: 'none', background: 'var(--color-primary)', color: '#fff',
  fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
}

export default function ActivarPruebaPage() {
  const router = useRouter()
  const token = typeof router.query.token === 'string' ? router.query.token : ''
  const [datos, setDatos] = useState<ActivacionDePrueba | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<Plan>('base')
  const [conAvanzado, setConAvanzado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [guardado, setGuardado] = useState(false)

  useEffect(() => {
    if (!router.isReady) return
    if (!token) { setError('Este link no es válido.'); return }
    getActivacionDePrueba(token)
      .then((d) => { setDatos(d); setPlan(d.turnos ? d.turnos.plan : d.planElegido); setConAvanzado(d.turnos?.avanzado ?? false) })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'No pudimos cargar tu plan. Probá de nuevo en un rato.'))
  }, [router.isReady, token])

  async function continuar() {
    if (!datos || enviando) return
    setEnviando(true)
    setError(null)
    try {
      const r = await activarPrueba(token, plan, datos.turnos?.precioAvanzado ? conAvanzado : undefined)
      if (r.initPoint) {
        window.location.href = r.initPoint
        return
      }
      setGuardado(true)
      setEnviando(false)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No pudimos seguir. Probá de nuevo en un rato.')
      setEnviando(false)
    }
  }

  const titulo = datos ? `Activá el plan de ${datos.negocio}` : 'Activá tu plan'
  const turnos = datos?.turnos ?? null
  // Con una API anterior no viene el precio del Avanzado: no se ofrece.
  const preciosAvanzado = turnos ? avanzadoPorPlan(turnos) : null
  const incluido = esPlanTurnos(plan) && avanzadoIncluido(plan)
  const frase = fraseDeResultados(turnos?.resultados)
  // Lo que se corta si no paga: la tienda, la página de reservas de un negocio de Turnos o la de uno de Traslados.
  const lugar = turnos ? 'tu página de reservas' : datos?.traslados ? 'tu página' : 'la tienda'

  return (
    <>
      <Head>
        <title>{titulo} · Órbita</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main style={{ minHeight: '100vh', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={tarjeta}>
          {!datos && !error && <p style={{ margin: 0, fontSize: 15, color: 'var(--color-muted)', textAlign: 'center' }}>Cargando…</p>}

          {!datos && error && (
            <>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text)', margin: '0 0 8px' }}>No pudimos abrir tu plan</h1>
              <p style={{ fontSize: 15, color: 'var(--color-body)', margin: 0, lineHeight: 1.55 }}>{error}</p>
            </>
          )}

          {datos && datos.activo && (
            <>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text)', margin: '0 0 8px' }}>Tu plan ya está activo</h1>
              <p style={{ fontSize: 15, color: 'var(--color-body)', margin: 0, lineHeight: 1.55 }}>
                {datos.negocio} está al día. Podés ver tu plan en tu panel, en Configuración → Suscripción.
              </p>
            </>
          )}

          {datos && !datos.activo && (
            <>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: '0 0 8px', lineHeight: 1.25 }}>{titulo}</h1>
              <p style={{ fontSize: 15, color: 'var(--color-body)', margin: '0 0 22px', lineHeight: 1.55 }}>
                {datos.pausada
                  ? `${turnos ? 'Tu página de reservas' : datos.traslados ? 'Tu página' : 'Tu tienda'} está en pausa, pero no se borró nada. Activá el plan y vuelve a estar online al instante.`
                  : datos.esPrueba === false
                    ? new Date(datos.vence).getTime() > Date.now()
                      ? `Tu plan está cubierto hasta el ${fecha(datos.vence)}. Elegí cómo seguís.`
                      : `Tu plan venció. Pagalo para que ${lugar} siga online.`
                    : new Date(datos.vence).getTime() > Date.now()
                      ? `Tu prueba gratis termina el ${fecha(datos.vence)}. Elegí tu plan para que ${lugar} siga online sin cortes.`
                      : `Tu prueba gratis terminó. Activá el plan para que ${lugar} siga online.`}
              </p>

              <fieldset style={{ border: 'none', margin: '0 0 20px', padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <legend style={{ fontSize: 13, color: 'var(--color-muted)', marginBottom: 10, padding: 0 }}>Plan mensual, sin permanencia</legend>
                {turnos && PLANES_TURNOS.map((p) => {
                  const elegido = plan === p
                  const n = AGENDAS_POR_PLAN[p]
                  return (
                    <label
                      key={p}
                      style={{
                        display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', borderRadius: 12, cursor: 'pointer',
                        border: `1.5px solid ${elegido ? 'var(--color-primary)' : 'var(--color-border)'}`, transition: 'border-color 150ms',
                      }}
                    >
                      <input type="radio" name="plan" value={p} checked={elegido} onChange={() => setPlan(p)} style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, accentColor: 'var(--color-primary)' }} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>
                          {NOMBRE_PLAN[p]} <span style={{ fontWeight: 400, color: 'var(--color-muted)' }}>· {n === 1 ? '1 agenda' : `hasta ${n} agendas`}</span>
                        </span>
                        <span style={{ display: 'block', fontSize: 15, color: 'var(--color-text)', marginTop: 2 }}>{fmtMoney(turnos.precios[p])} por mes</span>
                      </span>
                    </label>
                  )
                })}
                {!turnos && (['base', 'avanzado'] as const).map((p) => {
                  const precio = precioDe(datos, p)
                  const elegido = plan === p
                  return (
                    <label
                      key={p}
                      style={{
                        display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', borderRadius: 12, cursor: 'pointer',
                        border: `1.5px solid ${elegido ? 'var(--color-primary)' : 'var(--color-border)'}`, transition: 'border-color 150ms',
                      }}
                    >
                      <input type="radio" name="plan" value={p} checked={elegido} onChange={() => setPlan(p)} style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, accentColor: 'var(--color-primary)' }} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>{p === 'base' ? 'Base' : 'Base + Avanzado'}</span>
                        <span style={{ display: 'block', fontSize: 15, color: 'var(--color-text)', marginTop: 2 }}>{precio.principal}</span>
                        {precio.detalle && <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>{precio.detalle}</span>}
                        {p === 'avanzado' && datos.esPrueba !== false && <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>Es lo que tuviste durante la prueba.</span>}
                      </span>
                    </label>
                  )
                })}
              </fieldset>

              {turnos && preciosAvanzado && esPlanTurnos(plan) && (
                <div style={{ margin: '0 0 20px' }}>
                  <label
                    style={{
                      display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', borderRadius: 12, cursor: incluido ? 'default' : 'pointer',
                      border: `1.5px solid ${incluido || conAvanzado ? 'var(--color-primary)' : 'var(--color-border)'}`, transition: 'border-color 150ms',
                    }}
                  >
                    <input
                      type="checkbox" checked={incluido || conAvanzado} disabled={incluido} onChange={(e) => setConAvanzado(e.target.checked)}
                      style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, accentColor: 'var(--color-primary)' }}
                    />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>
                        Avanzado <span style={{ fontWeight: 400, color: 'var(--color-muted)' }}>· {incluido ? 'incluido en Centro' : `${fmtMoney(preciosAvanzado[plan])} más por mes`}</span>
                      </span>
                      <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>
                        Orbi contesta tu WhatsApp y saca turnos, y tus clientes reciben el aviso de que les toca volver.
                      </span>
                      {frase && <span style={{ display: 'block', fontSize: 14, color: 'var(--color-text)', marginTop: 8, lineHeight: 1.45 }}>{datos.esPrueba !== false ? 'En tu prueba: ' : 'En este período: '}{frase}</span>}
                    </span>
                  </label>
                  <p style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15, fontWeight: 600, color: 'var(--color-text)', margin: '16px 0 0' }}>
                    <span>Total por mes</span><span aria-live="polite">{fmtMoney(montoTurnos(turnos.precios, preciosAvanzado, plan, conAvanzado))}</span>
                  </p>
                </div>
              )}

              {guardado ? (
                <p role="status" style={{ fontSize: 15, color: 'var(--color-text)', margin: 0, lineHeight: 1.55 }}>
                  Listo, guardamos tu elección. Desde el {fecha(datos.desde)} vas a poder pagar desde este mismo link; te lo recordamos por email.
                </p>
              ) : (
                <>
                  <button type="button" onClick={continuar} disabled={enviando} className="ds-hover" style={{ ...boton, opacity: enviando ? 0.6 : 1, cursor: enviando ? 'wait' : 'pointer' }}>
                    {enviando ? 'Un momento…' : datos.puedeActivar ? 'Pagar' : 'Guardar mi elección'}
                  </button>
                  {!datos.puedeActivar && (
                    <p style={{ fontSize: 13, color: 'var(--color-muted)', margin: '10px 0 0', lineHeight: 1.5 }}>
                      {datos.esPrueba !== false ? `El pago se habilita el ${fecha(datos.desde)}, los últimos días de la prueba.` : `El pago se habilita el ${fecha(datos.desde)}, cuando termina el período que ya está cubierto.`}
                    </p>
                  )}
                </>
              )}
              {error && <p role="alert" style={{ fontSize: 14, color: 'var(--color-error)', margin: '12px 0 0' }}>{error}</p>}

              {datos.subdominio && (
                <p style={{ fontSize: 13, color: 'var(--color-muted)', margin: '20px 0 0' }}>
                  {turnos || datos.traslados ? 'Tu página' : 'Tu tienda'}: <a href={tenantUrl(datos.subdominio)} style={{ color: 'var(--color-primary)' }}>{tenantUrl(datos.subdominio).replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>
                </p>
              )}
            </>
          )}
        </div>
      </main>
    </>
  )
}
