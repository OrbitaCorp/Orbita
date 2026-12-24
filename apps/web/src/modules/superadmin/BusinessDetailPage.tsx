import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { platformApi } from '@/lib/platform/api'
import { ArcaCard } from './ArcaCard'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { apexUrl } from '@/lib/tenant'
import { esCuentaDeDemostracion } from '@/lib/platform/demo/modo'
import { SuperAdminShell } from './Shell'
import { navDelRol } from './SuperAdminDashboard'
import {
  useFetch, Grid, Card, Table, StatusBadge, SubBadge, Loader, ErrorBox, Empty, Chip,
  ModalShell, Field, ConfirmModal, Kpi, ROLE_LABELS,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
  money, date, ACTION_LABELS,
  humanize, PRODUCT_STATUS_LABELS, PAYMENT_STATUS_LABELS, MEMBER_ROLE_LABELS,
  DOMAIN_SOURCE_LABELS, DOMAIN_STATUS_LABELS, PLAN_LABELS,
} from './ui'
import { LineSeriesChart, AreaSeriesChart, ChartSkeleton, RangePicker, useRange, fmtMoney } from './charts'
import { GoogleCard } from './GoogleCard'
import { NOMBRE_PLAN, type PlanTurnos } from '@/modules/turnos/datos/planes'

// Página completa de detalle de negocio — orbita.site/superadmin/negocios/:id.
// Reemplaza el drawer lateral que existía antes (RBT — dashboard de super
// admin): un negocio real tiene demasiada información como para vivir en un
// panel de 560px, y no tenía sentido perder el gráfico/catálogo/reseñas ahí.

export function BusinessDetailPage() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const id = typeof router.query.id === 'string' ? router.query.id : null
  // El rol de marketing no tiene ficha de negocio (el servidor se la niega): vuelve a Negocios, donde ve el contacto.
  const esMarketing = user?.type === 'platform_admin' && user.admin.role === 'MARKETING'
  useEffect(() => {
    if (esMarketing) void router.replace('/superadmin?seccion=negocios')
  }, [esMarketing, router])
  const cerrarSesion = () => void logout().then(() => (window.location.href = apexUrl('/login')))
  // El mismo menú que en el resto del superadmin: el de su rol. La cuenta de demostración ve solo sus tres secciones
  // (y la ficha de un negocio de ejemplo); para un superadmin o un operador es el menú completo de siempre.
  const menu = navDelRol(
    user?.type === 'platform_admin' ? user.admin.role : undefined,
    user?.type === 'platform_admin' ? (user.admin.permisos ?? []) : [],
  )

  return (
    <RequireAuth type="platform_admin">
      <SuperAdminShell
        items={menu}
        activo="negocios"
        onNavegar={(seccion) => void router.push(`/superadmin?seccion=${seccion}`)}
        usuario={{
          nombre: user?.type === 'platform_admin' ? user.admin.name : '',
          rol: user?.type === 'platform_admin' ? (ROLE_LABELS[user.admin.role] ?? user.admin.role) : '',
        }}
        onCerrarSesion={cerrarSesion}
        demostracion={esCuentaDeDemostracion(user)}
      >
        <div style={{ marginBottom: 18 }}>
          <button onClick={() => router.push('/superadmin?seccion=negocios')} className="ds-hover" style={btnGhostSm}>
            <ArrowLeft size={14} strokeWidth={1.75} /> Volver a Negocios
          </button>
        </div>
        {id && !esMarketing ? <Detalle businessId={id} /> : <Loader />}
      </SuperAdminShell>
    </RequireAuth>
  )
}

function Detalle({ businessId }: { businessId: string }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [suspendiendo, setSuspendiendo] = useState(false)
  const [reactivando, setReactivando] = useState(false)
  const [ocultando, setOcultando] = useState(false)
  const [mostrando, setMostrando] = useState(false)
  const [marcandoPrueba, setMarcandoPrueba] = useState(false)
  const [cediendo, setCediendo] = useState(false)
  const [modificando, setModificando] = useState(false)
  const [range, setRange] = useRange(30)

  const { data: d, error } = useFetch(() => platformApi.business(businessId), [businessId, reloadKey])
  const { data: series, loading: cargandoSeries } = useFetch(() => platformApi.businessSeries(businessId, range), [businessId, range])
  const { data: productos } = useFetch(() => platformApi.businessProducts(businessId), [businessId])
  const { data: reseñas } = useFetch(() => platformApi.businessReviews(businessId), [businessId])

  if (error) return <ErrorBox msg="No se pudo cargar el negocio." />
  if (!d) return <Loader />

  const onChanged = () => setReloadKey((k) => k + 1)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 14, padding: '20px 22px', boxShadow: 'var(--shadow-card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: 0, letterSpacing: '-0.01em' }}>{d.name}</h1>
          <StatusBadge status={d.status} />
          {(d.isTest || d.isDemo) && <Chip text={d.isDemo ? 'Demo pública' : 'De prueba'} tone="gray" />}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {/* Los de prueba siguen funcionando, pero no cuentan en las métricas ni en Seguimiento. */}
            {!d.isDemo && (
              <button onClick={() => setMarcandoPrueba(true)} className="ds-hover" style={btnGhostSm}>
                {d.isTest ? 'Marcar como real' : 'Marcar como de prueba'}
              </button>
            )}
            {/* Moderación suave: la tienda sigue vendiendo, solo deja de ofrecerse a Google y al directorio. */}
            {d.hiddenFromSearch ? (
              <button onClick={() => setMostrando(true)} className="ds-hover" style={btnGhostSm}>Volver a mostrar en Google</button>
            ) : (
              <button onClick={() => setOcultando(true)} className="ds-hover" style={btnGhostSm}>Ocultar de Google y del directorio</button>
            )}
            {d.status === 'paused' ? (
              <button onClick={() => setReactivando(true)} className="ds-hover" style={btnGhostSm}>Reactivar negocio</button>
            ) : (
              <button onClick={() => setSuspendiendo(true)} className="ds-hover" style={{ ...btnGhostSm, color: 'var(--color-error)', borderColor: 'var(--color-error)' }}>Suspender negocio</button>
            )}
          </div>
        </div>
        <a
          href={`https://${d.subdomain}.orbita.site`}
          target="_blank"
          rel="noreferrer"
          className="ds-link"
          style={{ fontSize: 13.5, color: 'var(--color-primary)', fontFamily: '"Geist Mono", monospace', textDecoration: 'none' }}
        >
          {d.subdomain}.orbita.site ↗
        </a>
        {d.hiddenFromSearch && (
          <div style={{ fontSize: 13, color: 'var(--color-warning, #B45309)', marginTop: 8 }}>
            Oculta de Google y del directorio (sigue en línea y vendiendo){d.hiddenFromSearchReason ? `: ${d.hiddenFromSearchReason}` : '.'}
          </div>
        )}
        {/* Se arman las partes y recién después se unen: un negocio sin rubro
            dejaba la línea empezando con un "·" suelto. */}
        <div style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 6 }}>
          {[
            d.industry,
            d.subrubros?.length ? d.subrubros.join(', ') : null,
            `dado de alta el ${date(d.createdAt)}`,
          ].filter(Boolean).join(' · ')}
        </div>
      </div>

      <Grid>
        <Kpi label="Ventas totales" value={money(d.metrics.salesAllTime)} accent hint="Desde que abrió" />
        <Kpi label="Ventas últimos 30 días" value={money(d.metrics.salesLast30Days)} hint="Lo facturado este mes" />
        <Kpi label="Pedidos totales" value={String(d.metrics.orders)} hint={`${d.metrics.ordersLast30Days} en los últimos 30 días`} />
        <Kpi label="Pedidos últimos 30 días" value={String(d.metrics.ordersLast30Days)} />
        <Kpi label="Clientes" value={String(d.metrics.customers)} hint="Compraron alguna vez" />
        <Kpi label="Productos" value={String(d.metrics.products)} hint="Cargados en el catálogo" />
      </Grid>

      {/* Un solo selector de período para los dos gráficos de abajo: antes
          vivía adentro de la primera tarjeta y solo se entendía que también
          afectaba a la segunda probándolo. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-text)' }}>Actividad</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>

      <Card
        title="Pedidos y clientes nuevos por día"
        subtitle="Cómo se mueve el negocio día a día"
      >
        {!series ? <ChartSkeleton /> : (
          <LineSeriesChart
            data={series.series.map((p) => ({ date: p.date, pedidos: p.orders, clientes: p.newCustomers }))}
            series={[
              { key: 'pedidos', label: 'Pedidos' },
              { key: 'clientes', label: 'Clientes nuevos' },
            ]}
            cargando={cargandoSeries}
          />
        )}
      </Card>

      <Card title="Ventas por día" subtitle="Facturación diaria del negocio">
        {!series ? <ChartSkeleton /> : (
          <AreaSeriesChart
            data={series.series.map((p) => ({ date: p.date, value: p.sales }))}
            label="Ventas"
            formatValue={fmtMoney}
            cargando={cargandoSeries}
          />
        )}
      </Card>

      <Card
        title="Suscripción"
        subtitle="El plan que paga el negocio para usar Órbita"
        action={
          // Con una cortesía en curso, el botón la modifica (fecha y motivo);
          // si no, cede una nueva.
          d.subscription?.origin === 'COMP'
            ? <button onClick={() => setModificando(true)} className="ds-hover" style={btnGhostSm}>Modificar cortesía</button>
            : <button onClick={() => setCediendo(true)} className="ds-hover" style={btnGhostSm}>Ceder licencia de cortesía</button>
        }
      >
        {d.subscription ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <SubBadge status={d.subscription.status} origin={d.subscription.origin} />
              <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>Plan {humanize(d.subscription.plan, PLAN_LABELS)}</span>
              {/* Turnos: el plan por tamaño que eligió y si sumó el Avanzado. */}
              {d.subscription.turnosPlan && (
                <span style={{ color: 'var(--color-muted)' }}>· Turnos {NOMBRE_PLAN[d.subscription.turnosPlan as PlanTurnos] ?? d.subscription.turnosPlan}{d.subscription.turnosAvanzado && d.subscription.turnosPlan !== 'centro' ? ' + Avanzado' : ''}</span>
              )}
              <span style={{ color: 'var(--color-muted)' }}>·</span>
              <span style={{ color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', fontWeight: 600 }}>{money(d.subscription.amount)}</span>
              <span style={{ color: 'var(--color-muted)' }}>por mes</span>
            </div>
            <div style={{ color: 'var(--color-body)' }}>
              {d.subscription.origin === 'COMP' ? 'Cortesía vigente hasta el' : 'Pago al día hasta el'}{' '}
              <strong style={{ color: 'var(--color-text)' }}>{date(d.subscription.currentPeriodEnd)}</strong>
            </div>
            {d.subscription.grantReason && (
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--color-violet-bg)', color: 'var(--color-body)', fontSize: 13 }}>
                <strong style={{ color: 'var(--color-text)' }}>Cortesía:</strong> {d.subscription.grantReason}
                {d.subscription.grantedBy ? `, la cedió ${d.subscription.grantedBy.name}` : ''}
              </div>
            )}
            {d.subscription.payments.length > 0 && (
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted)', marginBottom: 8 }}>Últimos pagos</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {d.subscription.payments.slice(0, 5).map((p) => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13, padding: '7px 0', borderBottom: '1px solid var(--color-border)' }}>
                      <span style={{ color: 'var(--color-muted)' }}>{date(p.periodStart)} – {date(p.periodEnd)}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', fontWeight: 600 }}>{money(p.amount)}</span>
                        <Chip text={humanize(p.status, PAYMENT_STATUS_LABELS)} tone={p.status === 'APPROVED' ? 'green' : p.status === 'PENDING' ? 'amber' : 'red'} title={`Estado en el sistema: ${p.status}`} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <LinkDePago businessId={d.id} />
          </div>
        ) : (
          <Empty text="Este negocio todavía no tiene ninguna suscripción." />
        )}
      </Card>

      <Card
        title="Catálogo"
        subtitle="Los productos que tiene cargados el negocio"
        action={<Chip text={`${productos?.data.length ?? '…'}`} tone="gray" />}
        noPad
      >
        {!productos ? <Loader /> : productos.data.length === 0 ? (
          <Empty text="Todavía no cargó ningún producto." />
        ) : (
          <Table
            head={['Producto', 'Categoría', 'Estado', 'Precio', 'Stock']}
            alignRight={[3, 4]}
            rows={productos.data.map((p) => ({
              key: p.id,
              cells: [
                <span key="n" style={{ fontWeight: 600, color: 'var(--color-text)' }}>{p.name}</span>,
                p.categoryName ?? <span key="c" style={{ color: 'var(--color-subtle)' }}>Sin categoría</span>,
                <Chip key="st" text={humanize(p.status, PRODUCT_STATUS_LABELS)} tone={p.status === 'PUBLISHED' ? 'green' : p.status === 'OUT_OF_STOCK' ? 'amber' : 'gray'} dot title={`Estado en el sistema: ${p.status}`} />,
                <span key="pr" style={{ fontFamily: '"Geist Mono", monospace', color: 'var(--color-text)', fontWeight: 500 }}>{money(p.basePrice)}</span>,
                <span key="s" style={{ fontFamily: '"Geist Mono", monospace', color: p.totalStock === 0 ? 'var(--color-error)' : 'var(--color-text)', fontWeight: 500 }}>{p.totalStock}</span>,
              ],
            }))}
          />
        )}
      </Card>

      <Card
        title="Reseñas de clientes"
        subtitle="Lo que escribieron los compradores sobre los productos"
        action={<Chip text={`${reseñas?.data.length ?? '…'}`} tone="gray" />}
      >
        {!reseñas ? <Loader /> : reseñas.data.length === 0 ? <Empty text="Todavía nadie dejó una reseña." /> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {reseñas.data.map((r) => (
              <div key={r.id} style={{ borderLeft: '2px solid var(--color-border)', paddingLeft: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13, marginBottom: 5, flexWrap: 'wrap' }}>
                  <span style={{ color: 'var(--color-muted)' }}>
                    <strong style={{ color: 'var(--color-text)' }}>{r.customerName}</strong> sobre {r.productName}
                  </span>
                  <span style={{ color: 'var(--color-subtle)', fontSize: 12.5 }}>{date(r.createdAt)}</span>
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.55 }}>{r.text}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Equipo"
        subtitle="Las personas que trabajan en este negocio"
        action={<Chip text={`${d.team.length}`} tone="gray" />}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {d.team.map((m) => (
            <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13.5, padding: '9px 0', borderBottom: '1px solid var(--color-border)', flexWrap: 'wrap' }}>
              <span>
                <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{m.name}</span>
                <span style={{ color: 'var(--color-muted)', fontSize: 12.5 }}> · {m.email}</span>
              </span>
              <Chip text={humanize(m.role, MEMBER_ROLE_LABELS)} tone={m.role === 'owner' ? 'blue' : 'gray'} />
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Dominios propios"
        subtitle="Direcciones web además de la de orbita.site"
        action={<Chip text={`${d.customDomains.length}`} tone="gray" />}
      >
        {d.customDomains.length === 0 ? <Empty text="Usa solo su dirección de orbita.site." /> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {d.customDomains.map((dom) => (
              <div key={dom.domain} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 13.5, padding: '9px 0', borderBottom: '1px solid var(--color-border)', flexWrap: 'wrap' }}>
                <span style={{ fontFamily: '"Geist Mono", monospace', color: 'var(--color-text)', fontWeight: 500 }}>{dom.domain}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Chip text={humanize(dom.source, DOMAIN_SOURCE_LABELS)} tone={dom.source === 'PURCHASED' ? 'blue' : 'gray'} />
                  <Chip text={humanize(dom.status, DOMAIN_STATUS_LABELS)} tone={dom.status === 'ACTIVE' ? 'green' : 'amber'} dot title={`Estado en el sistema: ${dom.status}`} />
                  {dom.expiresAt && <span style={{ color: 'var(--color-muted)', fontSize: 12.5 }}>vence {date(dom.expiresAt)}</span>}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <GoogleCard businessId={businessId} />

      <ArcaCard businessId={businessId} />

      {d.activity.length > 0 && (
        <Card title="Qué hicimos con este negocio" subtitle="Acciones tomadas desde el panel de plataforma">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {d.activity.map((a, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'baseline', fontSize: 13.5, padding: '8px 0', borderBottom: '1px solid var(--color-border)' }}>
                <span style={{ color: 'var(--color-subtle)', fontSize: 12.5, whiteSpace: 'nowrap' }}>{date(a.createdAt)}</span>
                <span style={{ color: 'var(--color-body)' }}>
                  <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>{ACTION_LABELS[a.action] ?? a.action}</strong>
                  {a.admin ? ` por ${a.admin.name}` : ''}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {suspendiendo && (
        <SuspendModal
          businessName={d.name}
          onCancel={() => setSuspendiendo(false)}
          onConfirm={async (reason) => {
            await platformApi.suspendBusiness(d.id, reason)
            setSuspendiendo(false)
            onChanged()
          }}
        />
      )}
      {ocultando && (
        <OcultarModal
          businessName={d.name}
          onCancel={() => setOcultando(false)}
          onConfirm={async (reason) => {
            await platformApi.hideBusinessFromSearch(d.id, reason)
            setOcultando(false)
            onChanged()
          }}
        />
      )}
      {marcandoPrueba && (
        <ConfirmModal
          title={d.isTest ? `¿Marcar ${d.name} como real?` : `¿Marcar ${d.name} como de prueba?`}
          body={d.isTest
            ? 'Vuelve a contar en las métricas del superadmin (negocios, suscripciones, ingresos) y en Seguimiento.'
            : 'Sigue funcionando igual, pero deja de contar en las métricas del superadmin (negocios, suscripciones, ingresos) y en Seguimiento. Aparece en Negocios → De prueba.'}
          confirmLabel={d.isTest ? 'Marcar como real' : 'Marcar como de prueba'}
          onCancel={() => setMarcandoPrueba(false)}
          onConfirm={async () => {
            await (d.isTest ? platformApi.unmarkBusinessTest(d.id) : platformApi.markBusinessTest(d.id))
            setMarcandoPrueba(false)
            onChanged()
          }}
        />
      )}
      {mostrando && (
        <ConfirmModal
          title={`¿Volver a mostrar ${d.name}?`}
          body="La tienda vuelve a poder aparecer en Google y en el directorio de Órbita (en el directorio, si cumple los requisitos)."
          confirmLabel="Volver a mostrar"
          onCancel={() => setMostrando(false)}
          onConfirm={async () => {
            await platformApi.showBusinessInSearch(d.id)
            setMostrando(false)
            onChanged()
          }}
        />
      )}
      {reactivando && (
        <ConfirmModal
          title={`¿Reactivar ${d.name}?`}
          body="El negocio vuelve a operar con normalidad: su tienda y su suscripción quedan activas de nuevo."
          confirmLabel="Reactivar"
          onCancel={() => setReactivando(false)}
          onConfirm={async () => {
            await platformApi.reactivateBusiness(d.id)
            setReactivando(false)
            onChanged()
          }}
        />
      )}
      {modificando && d.subscription && (
        <EditCompModal
          businessName={d.name}
          finActual={d.subscription.currentPeriodEnd}
          estado={d.subscription.status}
          motivoActual={d.subscription.grantReason ?? ''}
          onCancel={() => setModificando(false)}
          onConfirm={async (input) => {
            await platformApi.updateComp(d.id, input)
            setModificando(false)
            onChanged()
          }}
        />
      )}
      {cediendo && (
        <GrantCompModal
          businessName={d.name}
          onCancel={() => setCediendo(false)}
          onConfirm={async (input) => {
            await platformApi.grantComp(d.id, input)
            setCediendo(false)
            onChanged()
          }}
        />
      )}
    </div>
  )
}

// Fecha (YYYY-MM-DD) de hoy y de un instante, en la hora de Argentina: es la
// que ve el equipo en el calendario y la de los avisos al negocio.
const hoyAr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
const diaAr = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })

// Extender o acortar una cortesía que ya existe. Hasta hoy, no antes: si se
// termina hoy, el negocio pasa por los mismos 7 días de gracia (con sus avisos)
// que cuando una cortesía vence sola, y después se suspende.
function EditCompModal({ businessName, finActual, estado, motivoActual, onCancel, onConfirm }: {
  businessName: string
  finActual: string
  estado: string
  motivoActual: string
  onCancel: () => void
  onConfirm: (input: { currentPeriodEnd: string; grantReason?: string }) => Promise<void>
}) {
  const hoy = hoyAr()
  const actual = diaAr(finActual)
  const [fecha, setFecha] = useState(actual < hoy ? hoy : actual)
  const [motivo, setMotivo] = useState(motivoActual)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const dias = Math.round((Date.parse(fecha) - Date.parse(actual)) / 86_400_000)
  const terminaHoy = fecha === hoy
  const sinCambios = dias === 0 && !terminaHoy && motivo.trim() === motivoActual.trim()
  const resumen = terminaHoy
    ? 'Termina hoy: el negocio entra en 7 días de gracia (le llegan los avisos) y después se suspende, igual que cuando una cortesía vence sola.'
    : dias === 0
      ? 'La fecha queda igual.'
      : dias > 0
        ? `Se extiende ${dias === 1 ? '1 día' : `${dias} días`}.${estado !== 'ACTIVE' ? ' Vuelve a quedar activa y, si estaba suspendida, la tienda se reactiva.' : ''}`
        : `Se acorta ${-dias === 1 ? '1 día' : `${-dias} días`}.`

  async function guardar() {
    setError('')
    if (!fecha || fecha < hoy) { setError('Elegí una fecha de hoy en adelante.'); return }
    if (!motivo.trim()) { setError('Completá el motivo.'); return }
    setEnviando(true)
    try {
      await onConfirm({
        // Hoy = ahora mismo; otro día = hasta el final de ese día en Argentina.
        currentPeriodEnd: terminaHoy ? new Date().toISOString() : new Date(`${fecha}T23:59:59-03:00`).toISOString(),
        grantReason: motivo.trim(),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo modificar la cortesía.')
      setEnviando(false)
    }
  }

  return (
    <ModalShell onClose={onCancel} title={`Modificar la cortesía de ${businessName}`}>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--color-body)' }}>
        Ahora vence el <strong style={{ color: 'var(--color-text)' }}>{date(finActual)}</strong>. Elegí otra fecha para extenderla o acortarla.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Vigente hasta">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} className="ds-field" style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
            <button type="button" onClick={() => setFecha(hoy)} className="ds-hover" style={btnGhost}>Terminar hoy</button>
          </div>
        </Field>
        <p role="status" style={{ margin: 0, fontSize: 13, color: terminaHoy ? 'var(--color-warning)' : 'var(--color-muted)', lineHeight: 1.5 }}>{resumen}</p>
        <Field label="Motivo (queda en el log de auditoría)">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} className="ds-field" style={inputStyle} />
        </Field>
      </div>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button type="button" onClick={onCancel} className="ds-hover" style={btnGhost}>Cancelar</button>
        <button type="button" onClick={guardar} disabled={enviando || sinCambios} className="ds-hover" style={{ ...btnPrimary, opacity: sinCambios ? 0.55 : 1 }}>
          {enviando ? 'Guardando…' : terminaHoy ? 'Terminar la cortesía hoy' : 'Guardar cambios'}
        </button>
      </div>
    </ModalShell>
  )
}

function GrantCompModal({ businessName, onCancel, onConfirm }: { businessName: string; onCancel: () => void; onConfirm: (input: { currentPeriodEnd: string; grantReason: string }) => Promise<void> }) {
  // Default: 3 meses desde hoy — mismo horizonte que un ciclo de facturación
  // normal (ver MP_SUBSCRIPTION_FREQUENCY en .env.example), el admin lo ajusta si quiere otra fecha.
  const defaultEnd = new Date()
  defaultEnd.setMonth(defaultEnd.getMonth() + 3)
  const [fecha, setFecha] = useState(defaultEnd.toISOString().slice(0, 10))
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  return (
    <ModalShell onClose={onCancel} title={`Ceder licencia a ${businessName}`}>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--color-body)' }}>
        El negocio queda con acceso completo y gratuito hasta la fecha elegida. Al vencer sin
        renovar, se suspende automáticamente, igual que una suscripción paga sin cobrar.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Vigente hasta">
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Motivo (queda en el log de auditoría)">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: cliente fundador, canje, prueba extendida…" className="ds-field" style={inputStyle} />
        </Field>
      </div>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button type="button" onClick={onCancel} className="ds-hover" style={btnGhost}>Cancelar</button>
        <button
          type="button"
          className="ds-hover"
          disabled={enviando}
          onClick={async () => {
            if (!motivo.trim()) { setError('Completá el motivo.'); return }
            setEnviando(true)
            setError('')
            try {
              // Hasta el final de ese día en Argentina, igual que EditCompModal.
              // Antes era `new Date(fecha)`: medianoche UTC, o sea las 21 h
              // del día ANTERIOR en Argentina — la cortesía duraba un día menos.
              await onConfirm({ currentPeriodEnd: new Date(`${fecha}T23:59:59-03:00`).toISOString(), grantReason: motivo.trim() })
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo ceder la licencia.')
              setEnviando(false)
            }
          }}
          style={btnPrimary}
        >
          {enviando ? 'Cediendo…' : 'Ceder licencia'}
        </button>
      </div>
    </ModalShell>
  )
}

// Ocultar una tienda de Google y del directorio SIN suspenderla: sigue en línea y
// vendiendo. Es la medida para un caso dudoso o una denuncia que se está
// investigando; suspender corta las ventas, esto solo corta la visibilidad.
function OcultarModal({ businessName, onCancel, onConfirm }: { businessName: string; onCancel: () => void; onConfirm: (reason?: string) => Promise<void> }) {
  const [reason, setReason] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  return (
    <ModalShell onClose={onCancel} title={`¿Ocultar ${businessName} de Google y del directorio?`}>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--color-body)' }}>
        La tienda deja de aparecer en orbita.site/tiendas y se le pide a Google que no la muestre. Sigue en línea y
        puede seguir vendiendo: los clientes que tengan el link la ven igual. Si Google ya la tenía indexada, puede
        tardar días en sacarla (para una urgencia, usá "Retirada de URLs" en Search Console).
      </p>
      <Field label="Motivo (opcional, queda en el log de auditoría)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: denuncia por marca ajena, en revisión…" className="ds-field" style={inputStyle} />
      </Field>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button type="button" onClick={onCancel} className="ds-hover" style={btnGhost}>Cancelar</button>
        <button
          type="button"
          className="ds-hover"
          disabled={enviando}
          onClick={async () => {
            setEnviando(true)
            setError('')
            try {
              await onConfirm(reason.trim() || undefined)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo ocultar la tienda.')
              setEnviando(false)
            }
          }}
          style={btnPrimary}
        >
          {enviando ? 'Ocultando…' : 'Ocultar'}
        </button>
      </div>
    </ModalShell>
  )
}

function SuspendModal({ businessName, onCancel, onConfirm }: { businessName: string; onCancel: () => void; onConfirm: (reason?: string) => Promise<void> }) {
  const [reason, setReason] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  return (
    <ModalShell onClose={onCancel} title={`¿Suspender ${businessName}?`}>
      <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--color-body)' }}>
        La tienda deja de aceptar pedidos hasta que la reactives. El equipo del negocio
        todavía puede entrar a su panel: suspenderla no les bloquea el acceso.
      </p>
      <Field label="Motivo (opcional, queda en el log de auditoría)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: falta de pago, incumplimiento de términos…" className="ds-field" style={inputStyle} />
      </Field>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <button type="button" onClick={onCancel} className="ds-hover" style={btnGhost}>Cancelar</button>
        <button
          type="button"
          className="ds-hover"
          disabled={enviando}
          onClick={async () => {
            setEnviando(true)
            setError('')
            try {
              await onConfirm(reason.trim() || undefined)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo suspender el negocio.')
              setEnviando(false)
            }
          }}
          style={{ ...btnPrimary, background: 'var(--color-error)' }}
        >
          {enviando ? 'Suspendiendo…' : 'Suspender'}
        </button>
      </div>
    </ModalShell>
  )
}

// El link para que el dueño pague el plan sin iniciar sesión (lo mismo que le da Orbi por WhatsApp si escribe "quiero
// pagar"). Sirve cuando no se acuerda cómo entrar al panel: se copia y se le manda.
function LinkDePago({ businessId }: { businessId: string }) {
  const [link, setLink] = useState<string | null>(null)
  const [estado, setEstado] = useState<'nada' | 'cargando' | 'copiado' | 'error'>('nada')
  const [error, setError] = useState('')

  async function copiar() {
    setEstado('cargando')
    try {
      const l = link ?? (await platformApi.linkDePago(businessId)).link
      setLink(l)
      try {
        await navigator.clipboard.writeText(l)
        setEstado('copiado')
      } catch {
        setEstado('nada') // sin permiso para el portapapeles: queda a la vista para copiarlo a mano
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el link')
      setEstado('error')
    }
  }

  return (
    <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button onClick={copiar} disabled={estado === 'cargando'} className="ds-hover" style={btnGhostSm}>
          {estado === 'cargando' ? 'Generando…' : 'Copiar link de pago'}
        </button>
        <span style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
          {estado === 'copiado' ? 'Copiado. Mandáselo al dueño: paga sin entrar al panel.' : 'Para el dueño que no puede entrar al panel.'}
        </span>
      </div>
      {link && (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Link de pago"
          style={{ marginTop: 8, width: '100%', fontSize: 12.5, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}
        />
      )}
      {estado === 'error' && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--color-error)' }}>{error}</p>}
    </div>
  )
}
