import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { platformApi } from '@/lib/platform/api'
import { ArcaCard } from './ArcaCard'
import { ChevronLeft, ExternalLink } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { apexUrl } from '@/lib/tenant'
import { esCuentaDeDemostracion } from '@/lib/platform/demo/modo'
import { SuperAdminShell } from './Shell'
import { navDelRol } from './SuperAdminDashboard'
import {
  useFetch, Card, Table, StatusBadge, SubBadge, Loader, ErrorBox, Empty, Chip, Avatar, Renglon,
  ModalShell, Field, ConfirmModal, Cifra, ROLE_LABELS,
  btnGhost, btnPrimary, inputStyle,
  money, date, ACTION_LABELS,
  humanize, conMayuscula, PRODUCT_STATUS_LABELS, PAYMENT_STATUS_LABELS, MEMBER_ROLE_LABELS,
  DOMAIN_SOURCE_LABELS, DOMAIN_STATUS_LABELS, PLAN_LABELS,
} from './ui'
import { BarSeriesChart, ChartSkeleton, RangePicker, useRange, fmtMoney, fmtMoneyCorto, cadaBarra } from './charts'
import { GoogleCard } from './GoogleCard'
import { NOMBRE_PLAN, type PlanTurnos } from '@/modules/turnos/datos/planes'

// Sin ventas la escala va de $0 a $1: los centavos del medio no se escriben.
const ejeDeVentas = (n: number) => (n > 0 && n <= 1 ? '' : fmtMoneyCorto(n))

// Página completa de detalle de negocio — orbita.site/superadmin/negocios/:id.
// Reemplaza el drawer lateral que existía antes (RBT — dashboard de super
// admin): un negocio real tiene demasiada información como para vivir en un
// panel de 560px, y no tenía sentido perder el gráfico/catálogo/reseñas ahí.

export function BusinessDetailPage() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const id = typeof router.query.id === 'string' ? router.query.id : null
  // El rol de marketing no tiene ficha de negocio (el servidor se la niega): vuelve a la cartera, que es lo que ve de los negocios.
  const esMarketing = user?.type === 'platform_admin' && user.admin.role === 'MARKETING'
  useEffect(() => {
    if (esMarketing) void router.replace('/superadmin?seccion=clientes')
  }, [esMarketing, router])
  const volver = () => void router.push('/superadmin?seccion=negocios')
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
        adentro={{ titulo: '', volverA: 'Negocios', onVolver: volver }}
      >
        {/* En el celular la vuelta está en la barra de arriba. */}
        <button type="button" onClick={volver} className="sa-volver"><ChevronLeft size={17} strokeWidth={2} aria-hidden="true" /> Volver a Negocios</button>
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

  const cuantos = (n: number | undefined) => <span className="sa-cuantos">{n ?? '…'}</span>
  const numero = (n: number) => n.toLocaleString('es-AR')

  // Tres pesos: primero cuánto vende y qué paga; después lo que se mira seguido (los gráficos, el catálogo, qué se puede
  // hacer); y más chico (cl-menor) los datos que se consultan de vez en cuando. `order` es el orden de lectura en el celular.
  return (
    <div className="sa-pantalla cl cl-ficha">
      <header className="sa-ficha-cab">
        <Avatar nombre={d.name} estado={d.status} size={64} />
        <div>
          <h1>{d.name}</h1>
          <p>
            <StatusBadge status={d.status} />
            {(d.isTest || d.isDemo) && <Chip text={d.isDemo ? 'Demo pública' : 'De prueba'} tone="gray" />}
            <a className="sa-link" href={`https://${d.subdomain}.orbita.site`} target="_blank" rel="noreferrer">
              {d.subdomain}.orbita.site <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            </a>
          </p>
          {/* Se arman las partes y recién después se unen: un negocio sin rubro
              dejaba la línea empezando con un "·" suelto. */}
          <small>
            {[
              d.industry && conMayuscula(d.industry),
              d.subrubros?.length ? d.subrubros.join(', ') : null,
              `dado de alta el ${date(d.createdAt)}`,
            ].filter(Boolean).join(' · ')}
          </small>
        </div>
      </header>
      {d.hiddenFromSearch && (
        <div className="sa-aviso" data-tono="amber">
          Oculta de Google y del directorio (sigue en línea y vendiendo){d.hiddenFromSearchReason ? `: ${d.hiddenFromSearchReason}` : '.'}
        </div>
      )}

      <div className="sa-ficha">
        <div className="sa-ficha-ancho">
          <section className="cl-cuanto" aria-label="Ventas, pedidos, clientes y productos" style={{ order: 1 }}>
            <div className="cl-manda">
              <span>Ventas totales</span>
              <strong><Cifra entran={10}>{money(d.metrics.salesAllTime)}</Cifra></strong>
              <small>{money(d.metrics.salesLast30Days)} en los últimos 30 días</small>
            </div>
            <dl className="cl-acompanan">
              <div><dt>Pedidos totales</dt><dd>{numero(d.metrics.orders)}</dd><dd>{d.metrics.ordersLast30Days} en los últimos 30 días</dd></div>
              <div><dt>Clientes</dt><dd>{numero(d.metrics.customers)}</dd><dd>compraron alguna vez</dd></div>
              <div><dt>Productos</dt><dd>{numero(d.metrics.products)}</dd></div>
            </dl>
          </section>

          {/* Un solo selector de período para los dos gráficos: alcanza a los dos, así que va arriba de los dos. */}
          <section className="cl-actividad" style={{ order: 5 }}>
            <div className="sa-herramientas">
              <h2>Actividad</h2>
              <div className="sa-empuja"><RangePicker value={range} onChange={setRange} /></div>
            </div>
            <div className="cl-graficos">
              <div>
                <h3>Ventas {cadaBarra(series?.series.length ?? 0)}</h3>
                {!series ? <ChartSkeleton alto={210} /> : (
                  <BarSeriesChart
                    alto={210}
                    data={series.series.map((p) => ({ date: p.date, value: p.sales }))}
                    series={[{ key: 'value', label: 'Ventas' }]}
                    formatValue={fmtMoney}
                    formatTick={ejeDeVentas}
                    vacio="No hubo ventas en este período."
                    cargando={cargandoSeries}
                  />
                )}
              </div>
              <div>
                <h3>Pedidos y clientes nuevos {cadaBarra(series?.series.length ?? 0)}</h3>
                {!series ? <ChartSkeleton alto={150} /> : (
                  <BarSeriesChart
                    alto={150}
                    data={series.series.map((p) => ({ date: p.date, pedidos: p.orders, clientes: p.newCustomers }))}
                    series={[
                      { key: 'pedidos', label: 'Pedidos', uno: 'Pedido' },
                      { key: 'clientes', label: 'Clientes nuevos', uno: 'Cliente nuevo' },
                    ]}
                    cargando={cargandoSeries}
                  />
                )}
              </div>
            </div>
          </section>

          <div className="cl-catalogo" style={{ order: 6 }}>
            <Card title="Catálogo" action={cuantos(productos?.data.length)} noPad>
              {!productos ? <Loader /> : productos.data.length === 0 ? (
                <Empty text="Todavía no cargó ningún producto." />
              ) : (
                <Table
                  head={['Producto', 'Categoría', 'Estado', 'Precio', 'Stock']}
                  alignRight={[3, 4]}
                  rows={productos.data.map((p) => ({
                    key: p.id,
                    movil: {
                      titulo: p.name,
                      detalle: [p.categoryName ?? 'Sin categoría', p.status === 'PUBLISHED' ? null : humanize(p.status, PRODUCT_STATUS_LABELS)].filter(Boolean).join(' · '),
                      derecha: <span className="sa-apilado"><strong className="sa-monto">{money(p.basePrice)}</strong><span className={p.totalStock === 0 ? 'sa-falta' : 'sa-hora'}>{p.totalStock === 0 ? 'sin stock' : `${p.totalStock} en stock`}</span></span>,
                    },
                    cells: [
                      <b key="n" className="sa-fuerte">{p.name}</b>,
                      p.categoryName ?? <span key="c" className="sa-apagado">Sin categoría</span>,
                      // Publicado es lo normal y queda apagado: así se ve lo que está sin stock o en borrador.
                      <Chip key="st" text={humanize(p.status, PRODUCT_STATUS_LABELS)} tone={p.status === 'PUBLISHED' ? 'gray' : p.status === 'OUT_OF_STOCK' ? 'amber' : 'green'} dot title={`Estado en el sistema: ${p.status}`} />,
                      <span key="pr" className="sa-monto">{money(p.basePrice)}</span>,
                      <span key="s" className={p.totalStock === 0 ? 'sa-falta' : 'sa-numero'}>{p.totalStock}</span>,
                    ],
                  }))}
                />
              )}
            </Card>
          </div>

          <div style={{ order: 8 }}>
            <Card title="Reseñas de clientes" action={cuantos(reseñas?.data.length)}>
              {!reseñas ? <Loader /> : reseñas.data.length === 0 ? <Empty text="Todavía nadie dejó una reseña." /> : (
                <div className="sa-resenas">
                  {reseñas.data.map((r) => (
                    <article key={r.id}>
                      <p>{r.text}</p>
                      <small><b>{r.customerName}</b> sobre {r.productName}, {date(r.createdAt)}</small>
                    </article>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>

        <div className="sa-ficha-lado">
          <div style={{ order: 2 }}>
            <Card title="Suscripción">
              {d.subscription ? (
                <>
                  <div className="sa-plan">
                    <strong><Cifra>{money(d.subscription.amount)}</Cifra></strong>
                    <span>
                      por mes, plan {humanize(d.subscription.plan, PLAN_LABELS)}
                      {/* Turnos: el plan por tamaño que eligió y si sumó el Avanzado. */}
                      {d.subscription.turnosPlan && ` · Turnos ${NOMBRE_PLAN[d.subscription.turnosPlan as PlanTurnos] ?? d.subscription.turnosPlan}${d.subscription.turnosAvanzado && d.subscription.turnosPlan !== 'centro' ? ' + Avanzado' : ''}`}
                    </span>
                  </div>
                  <dl className="sa-datos">
                    <div><dt>Estado</dt><dd><SubBadge status={d.subscription.status} origin={d.subscription.origin} /></dd></div>
                    <div><dt>{d.subscription.origin === 'COMP' ? 'Cortesía hasta el' : 'Pago al día hasta el'}</dt><dd>{date(d.subscription.currentPeriodEnd)}</dd></div>
                  </dl>
                  {d.subscription.grantReason && (
                    <p className="sa-nota sa-separada">
                      Cortesía: {d.subscription.grantReason}
                      {d.subscription.grantedBy ? `, la cedió ${d.subscription.grantedBy.name}` : ''}
                    </p>
                  )}
                  {d.subscription.payments.length > 0 && (
                    <div className="cl-pagos">
                      <h3>Últimos pagos</h3>
                      <ul>
                        {d.subscription.payments.slice(0, 5).map((p) => (
                          <li key={p.id}>
                            <span>{date(p.periodStart)} – {date(p.periodEnd)}</span>
                            <b>{money(p.amount)}</b>
                            <Chip dot text={humanize(p.status, PAYMENT_STATUS_LABELS)} tone={p.status === 'APPROVED' ? 'gray' : p.status === 'PENDING' ? 'amber' : 'red'} title={`Estado en el sistema: ${p.status}`} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <Empty text="Este negocio todavía no tiene ninguna suscripción." />
              )}
              <div className="sa-administrar cl-acciones">
                {d.subscription && <LinkDePago businessId={d.id} />}
                {/* Con una cortesía en curso, el botón la modifica (fecha y motivo); si no, cede una nueva. */}
                {d.subscription?.origin === 'COMP'
                  ? <button type="button" onClick={() => setModificando(true)}>Modificar cortesía</button>
                  : <button type="button" onClick={() => setCediendo(true)}>Ceder licencia de cortesía</button>}
              </div>
            </Card>
          </div>

          {/* Lo que se hace poco y tiene consecuencias, junto y con lo que pasa escrito al lado. */}
          <div style={{ order: 3 }}>
            <Card title="Administrar">
              <div className="sa-renglones sa-administrar">
                {/* Los de prueba siguen funcionando, pero no cuentan en las métricas ni en Seguimiento. */}
                {!d.isDemo && (
                  <button type="button" onClick={() => setMarcandoPrueba(true)}>
                    {d.isTest ? 'Marcar como real' : 'Marcar como de prueba'}
                    <small>{d.isTest ? 'Vuelve a contar en las métricas.' : 'Sigue funcionando, pero no cuenta en las métricas.'}</small>
                  </button>
                )}
                {/* Moderación suave: la tienda sigue vendiendo, solo deja de ofrecerse a Google y al directorio. */}
                {d.hiddenFromSearch ? (
                  <button type="button" onClick={() => setMostrando(true)}>Volver a mostrar en Google<small>Puede volver a aparecer en las búsquedas y en el directorio.</small></button>
                ) : (
                  <button type="button" onClick={() => setOcultando(true)}>Ocultar de Google y del directorio<small>Sigue en línea y vendiendo.</small></button>
                )}
                {d.status === 'paused' ? (
                  <button type="button" onClick={() => setReactivando(true)}>Reactivar negocio<small>Su tienda vuelve a aceptar pedidos.</small></button>
                ) : (
                  <button type="button" className="sa-peligro" onClick={() => setSuspendiendo(true)}>Suspender negocio<small>Su tienda deja de aceptar pedidos.</small></button>
                )}
              </div>
            </Card>
          </div>

          <div className="cl-menor" style={{ order: 4 }}>
            <Card title="Equipo" action={cuantos(d.team.length)}>
              <div className="sa-renglones">
                {d.team.map((m) => (
                  <Renglon key={m.id} imagen={<Avatar persona nombre={m.name} size={34} />} titulo={m.name} detalle={m.email} derecha={<span className="sa-hora">{humanize(m.role, MEMBER_ROLE_LABELS)}</span>} />
                ))}
              </div>
            </Card>
          </div>

          <div className="cl-menor" style={{ order: 7 }}>
            <Card title="Dominios propios" action={cuantos(d.customDomains.length)}>
              {d.customDomains.length === 0 ? <p className="sa-nota">Usa solo su dirección de orbita.site.</p> : (
                <div className="sa-renglones">
                  {d.customDomains.map((dom) => (
                    <Renglon
                      key={dom.domain}
                      titulo={dom.domain}
                      detalle={[humanize(dom.source, DOMAIN_SOURCE_LABELS), dom.expiresAt && `vence ${date(dom.expiresAt)}`].filter(Boolean).join(' · ')}
                      derecha={<Chip text={humanize(dom.status, DOMAIN_STATUS_LABELS)} tone={dom.status === 'ACTIVE' ? 'green' : 'amber'} dot title={`Estado en el sistema: ${dom.status}`} />}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="cl-menor" style={{ order: 10 }}><ArcaCard businessId={businessId} /></div>

          {d.activity.length > 0 && (
            <div className="cl-menor" style={{ order: 11 }}>
              <Card title="Qué hicimos con este negocio">
                <div className="sa-renglones">
                  {d.activity.map((a, i) => (
                    <Renglon key={i} titulo={ACTION_LABELS[a.action] ?? a.action} detalle={a.admin ? `Por ${a.admin.name}` : undefined} derecha={<span className="sa-hora">{date(a.createdAt)}</span>} />
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>

        <div className="sa-ficha-entera sa-ficha-google" style={{ order: 9 }}><GoogleCard businessId={businessId} /></div>
      </div>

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
        <div className="cl-sin-peligro">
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
        </div>
      )}
      {mostrando && (
        <div className="cl-sin-peligro">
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
        </div>
      )}
      {reactivando && (
        <div className="cl-sin-peligro">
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
        </div>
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
      <p className="sa-parrafo" style={{ marginBottom: 18 }}>
        Ahora vence el <strong style={{ color: 'var(--color-text)' }}>{date(finActual)}</strong>. Elegí otra fecha para extenderla o acortarla.
      </p>
      <div className="sa-formulario">
        <Field label="Vigente hasta">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="date" value={fecha} min={hoy} onChange={(e) => setFecha(e.target.value)} className="ds-field" style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
            <button type="button" onClick={() => setFecha(hoy)} className="ds-hover" style={btnGhost}>Terminar hoy</button>
          </div>
        </Field>
        <p role="status" className="sa-nota" style={terminaHoy ? { color: 'var(--chip-warning-fg)' } : undefined}>{resumen}</p>
        <Field label="Motivo (queda en el log de auditoría)">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} className="ds-field" style={inputStyle} />
        </Field>
      </div>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div className="sa-acciones" style={{ marginTop: 22 }}>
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
      <p className="sa-parrafo" style={{ marginBottom: 18 }}>
        El negocio queda con acceso completo y gratuito hasta la fecha elegida. Al vencer sin
        renovar, se suspende automáticamente, igual que una suscripción paga sin cobrar.
      </p>
      <div className="sa-formulario">
        <Field label="Vigente hasta">
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Motivo (queda en el log de auditoría)">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: cliente fundador, canje, prueba extendida…" className="ds-field" style={inputStyle} />
        </Field>
      </div>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div className="sa-acciones" style={{ marginTop: 22 }}>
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
      <p className="sa-parrafo" style={{ marginBottom: 18 }}>
        La tienda deja de aparecer en orbita.site/tiendas y se le pide a Google que no la muestre. Sigue en línea y
        puede seguir vendiendo: los clientes que tengan el link la ven igual. Si Google ya la tenía indexada, puede
        tardar días en sacarla (para una urgencia, usá "Retirada de URLs" en Search Console).
      </p>
      <Field label="Motivo (opcional, queda en el log de auditoría)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: denuncia por marca ajena, en revisión…" className="ds-field" style={inputStyle} />
      </Field>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div className="sa-acciones" style={{ marginTop: 22 }}>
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
      <p className="sa-parrafo" style={{ marginBottom: 18 }}>
        La tienda deja de aceptar pedidos hasta que la reactives. El equipo del negocio
        todavía puede entrar a su panel: suspenderla no les bloquea el acceso.
      </p>
      <Field label="Motivo (opcional, queda en el log de auditoría)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej: falta de pago, incumplimiento de términos…" className="ds-field" style={inputStyle} />
      </Field>
      {error && <div style={{ marginTop: 12 }}><ErrorBox msg={error} /></div>}
      <div className="sa-acciones" style={{ marginTop: 22 }}>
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
          style={{ ...btnPrimary, background: 'var(--color-error)', color: 'var(--color-bg)' }}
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
    <div>
      <button type="button" onClick={copiar} disabled={estado === 'cargando'}>
        {estado === 'cargando' ? 'Generando…' : 'Copiar link de pago'}
        <small>{estado === 'copiado' ? 'Copiado. Mandáselo al dueño: paga sin entrar al panel.' : 'Para el dueño que no puede entrar al panel.'}</small>
      </button>
      {link && (
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Link de pago"
          className="ds-field"
          style={{ ...inputStyle, width: '100%', marginBottom: 12, background: 'var(--color-surface)' }}
        />
      )}
      {estado === 'error' && <p role="alert" className="sa-nota" style={{ marginBottom: 12, color: 'var(--chip-error-fg)' }}>{error}</p>}
    </div>
  )
}
