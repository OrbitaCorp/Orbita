import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '@/hooks/useAuth'
import { apexUrl } from '@/lib/tenant'
import { normalizarWhatsApp } from '@/lib/utils'
import { esCuentaDeDemostracion } from '@/lib/platform/demo/modo'
import {
  platformApi,
  type AdminRow,
  type PlatformAdminRole,
  type LogRow,
  type MailTemplateRow,
  type TipoDeNegocios,
  type ModuloNegocio,
} from '@/lib/platform/api'
import {
  LayoutDashboard, Store, Globe, Users, ShieldCheck, ScrollText, Mail, Ticket, Tag, Wand2, ClipboardCheck, LifeBuoy,
  Search, Plus, DollarSign, Bot, Send, Blocks, Megaphone, HeartHandshake, Paintbrush, Workflow,
} from 'lucide-react'
import { SuperAdminShell, type ItemNav } from './Shell'
import { TabDescuentos } from './Descuentos'
import { TabCampanias } from './Campanias'
import { TabWizard } from './Wizard'
import { TabAuditoria } from './Auditoria'
import { TabModulos } from './Modulos'
import CrearNegocioAlquileres from './CrearNegocioAlquileres'
import { TabSoporte } from './Soporte'
import { TabCostos } from './Costos'
import { TabOrbi } from './Orbi'
import { TabCorreo } from './Correo'
import { TabMarketing } from './Marketing'
import { TabPlantillas } from './Plantillas'
import { TabSeguimiento } from './Seguimiento'
import { TabNegociosContacto } from './NegociosContacto'
import { TabSitio } from './sitio/Sitio'
import { NOMBRE_CORTO_DE_PERMISO, PERMISOS_DE_PLATAFORMA, tienePermiso, type PermisoDePlataforma } from '@/modules/superadmin/permisos'
import {
  useFetch, Grid, Row2, Kpi, Card, Table, StatusBadge, SubBadge, Pill, Chip,
  Loader, ErrorBox, Empty, ModalShell, Field, ConfirmModal, PageHeader,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
  money, date, dateTime, ROLE_LABELS, ACTION_LABELS,
  humanize, MODE_LABELS, DOMAIN_SOURCE_LABELS, DOMAIN_STATUS_LABELS, SSL_LABELS,
  SUB_ORIGIN_LABELS, SUB_STATUS_LABELS, PLAN_LABELS,
} from './ui'
import { LineSeriesChart, AreaSeriesChart, BarDistribution, ChartSkeleton, RangePicker, useRange, fmtMoney } from './charts'

// Panel de plataforma (super admin) — apex orbita.site/superadmin.

const ES_TAB = (v: unknown): v is Tab => typeof v === 'string' && NAV.some((n) => n.id === v)

// El rol de marketing ve solo estas secciones (el servidor además le cierra todo lo demás, aunque llame a la API a mano).
// En Negocios ve otra pantalla: solo contacto y dirección de la tienda (NegociosContacto.tsx).
const SECCIONES_DE_MARKETING: Tab[] = ['resumen', 'negocios', 'marketing', 'correo']
// Lo que un permiso le suma a quien no ve esa sección por su rol (Superadmin → Admins → Editar). Hoy, a alguien de
// marketing con el permiso «sitio» le aparece «Sitio web» (la API lo deja entrar con ese mismo permiso).
const SECCION_DE_PERMISO: Partial<Record<Tab, PermisoDePlataforma>> = { sitio: 'sitio' }
// La cuenta de demostración (rol REVISOR: la que se les da a Apple y a Google para revisar la app) ve solo estas tres,
// y con negocios y consultas de ejemplo (lib/platform/demo). Un permiso no le suma ninguna: no es del equipo.
const SECCIONES_DE_DEMOSTRACION: Tab[] = ['resumen', 'negocios', 'soporte']
export const navDelRol = (rol: string | undefined, permisos: string[] = []) => (
  rol === 'REVISOR'
    ? NAV.filter((n) => SECCIONES_DE_DEMOSTRACION.includes(n.id))
    : rol === 'MARKETING'
      ? NAV.filter((n) => SECCIONES_DE_MARKETING.includes(n.id) || (SECCION_DE_PERMISO[n.id] !== undefined && permisos.includes(SECCION_DE_PERMISO[n.id]!)))
      : rol === 'OPERATOR' ? NAV.filter((n) => n.id !== 'plantillas') // la API se las muestra solo al superadmin
        : NAV
)

export function SuperAdminDashboard() {
  const { user, logout, marcarContrasenaPropia } = useAuth()
  const router = useRouter()
  // La sección vive en la URL (?seccion=negocios), no en un useState: así cada
  // sección queda enlazable, el botón "atrás" del navegador funciona, y el
  // "volver" de la ficha de un negocio aterriza en Negocios y no en Resumen.
  const rol = user?.type === 'platform_admin' ? user.admin.role : undefined
  const permisos = user?.type === 'platform_admin' ? (user.admin.permisos ?? []) : []
  const visibles = navDelRol(rol, permisos)
  const tab: Tab = ES_TAB(router.query.seccion) && visibles.some((n) => n.id === router.query.seccion) ? router.query.seccion : 'resumen'
  const setTab = (t: Tab) => void router.push(`/superadmin?seccion=${t}`, undefined, { shallow: true })

  // Consultas de soporte abiertas, para la pastilla del sidebar: es lo único
  // del panel que espera una acción del equipo, así que tiene que verse desde
  // cualquier sección, no solo entrando a Soporte. Se vuelve a pedir cada
  // minuto (solo con la pestaña visible) y cada vez que Soporte avisa que
  // respondió o cerró algo, para que el número no quede viejo un minuto.
  // Marketing no ve soporte ni el estado de Orbi: no se piden (el servidor se los negaría).
  // La cuenta de demostración sí ve Soporte, y su pastilla sale de las consultas de ejemplo (con esa cuenta el
  // cliente de plataforma no llega a la API). El estado de Orbi se pide solo a quien tiene esa sección en el menú.
  const esAdmin = !!user && user.type === 'platform_admin' && user.admin.role !== 'MARKETING'
  const esDemo = esCuentaDeDemostracion(user)
  const veOrbi = esAdmin && visibles.some((n) => n.id === 'orbi')
  const [tickSoporte, setTickSoporte] = useState(0)
  const refrescarSoporte = () => setTickSoporte((k) => k + 1)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setTickSoporte((k) => k + 1)
    }, 60_000)
    return () => clearInterval(t)
  }, [])
  const { data: resumenSoporte } = useFetch(
    () => (esAdmin ? platformApi.supportSummary() : Promise.resolve(null)),
    [esAdmin, tickSoporte],
  )
  const abiertas = resumenSoporte?.open ?? 0
  // Orbi apagado: pastilla "1" en su ítem. Se pide con el mismo ritmo que Soporte.
  const { data: estadoOrbi } = useFetch(
    () => (veOrbi ? platformApi.orbiEstado().catch(() => null) : Promise.resolve(null)),
    [veOrbi, tickSoporte],
  )
  const orbiApagado = estadoOrbi?.estado.status === 'MAINTENANCE' ? 1 : 0
  const items = visibles.map((n) => (
    n.id === 'soporte' ? { ...n, badge: abiertas }
      : n.id === 'orbi' ? { ...n, badge: orbiApagado, badgeLabel: 'apagado' }
        : n
  ))

  // Hasta que el router tiene la query, la sección sería "resumen" por
  // default: un link directo (?seccion=modulos&modulo=…) montaba un instante
  // el Resumen y disparaba sus cuatro pedidos antes de ir a donde tenía que ir.
  if (!user || user.type !== 'platform_admin' || !router.isReady) return null

  const cerrarSesion = () => void logout().then(() => (window.location.href = apexUrl('/login')))

  // Entró con la contraseña temporal que le generó un superadmin: no puede usar el panel hasta elegir una propia.
  if (user.admin.hasTempPassword) {
    return <ElegirContrasena email={user.admin.email} onListo={marcarContrasenaPropia} onSalir={cerrarSesion} />
  }

  return (
    <SuperAdminShell
      items={items}
      activo={tab}
      onNavegar={setTab}
      usuario={{ nombre: user.admin.name, rol: ROLE_LABELS[user.admin.role] ?? user.admin.role }}
      onCerrarSesion={cerrarSesion}
      demostracion={esDemo}
    >
      {tab === 'resumen' && <TabResumen sinFacturacion={user.admin.role === 'MARKETING'} />}
      {tab === 'wizard' && <TabWizard />}
      {/* Publicar es de superadmin, o de quien tenga el permiso «sitio»; el operador solo mira (lo mismo que exige la API). */}
      {tab === 'sitio' && <TabSitio puedeEditar={tienePermiso(user.admin, 'sitio')} />}
      {tab === 'negocios' && (user.admin.role === 'MARKETING' ? <TabNegociosContacto /> : <TabNegocios />)}
      {tab === 'seguimiento' && <TabSeguimiento puedeEnviar={user.admin.role === 'SUPERADMIN'} adminEmail={user.admin.email} />}
      {tab === 'soporte' && <TabSoporte currentAdminId={user.admin.id} onCambio={refrescarSoporte} />}
      {tab === 'dominios' && <TabDominios />}
      {tab === 'duenos' && <TabDuenos />}
      {tab === 'descuentos' && <TabDescuentos />}
      {tab === 'campanias' && <TabCampanias />}
      {tab === 'costos' && <TabCostos />}
      {tab === 'orbi' && <TabOrbi />}
      {tab === 'modulos' && <TabModulos />}
      {tab === 'auditoria' && <TabAuditoria currentAdminId={user.admin.id} />}
      {tab === 'admins' && <TabAdmins currentAdminId={user.admin.id} />}
      {tab === 'logs' && <TabLogs />}
      {tab === 'correo' && <TabCorreo puedeEnviar={user.admin.role !== 'OPERATOR'} puedeEditarCasillas={user.admin.role === 'SUPERADMIN'} adminEmail={user.admin.email} />}
      {tab === 'marketing' && <TabMarketing puedePublicar={user.admin.role !== 'OPERATOR'} puedeVerLeads={user.admin.role === 'SUPERADMIN'} puedeEditarSocios={user.admin.role === 'SUPERADMIN'} />}
      {tab === 'plantillas' && <TabPlantillas />}
      {tab === 'testeo' && <TabTesteo />}
    </SuperAdminShell>
  )
}

export type Tab = 'plantillas' | 'resumen' | 'wizard' | 'negocios' | 'seguimiento' | 'soporte' | 'dominios' | 'duenos' | 'descuentos' | 'campanias' | 'modulos' | 'auditoria' | 'admins' | 'logs' | 'testeo' | 'costos' | 'orbi' | 'correo' | 'marketing' | 'sitio'
// Mismos 7 destinos de siempre, en el mismo orden, ahora agrupados en el
// sidebar: primero la foto general, después lo que es de los clientes y al
// final lo de puertas adentro de Órbita.
export const NAV: ItemNav<Tab>[] = [
  { id: 'resumen', label: 'Resumen', Icono: LayoutDashboard, grupo: 'General' },
  // Antes de "Negocios" y en el grupo General a propósito: es el paso PREVIO a
  // que alguien sea un negocio, y se lee junto con el resumen, no con la
  // gestión de clientes que ya entraron.
  { id: 'wizard', label: 'Wizard', Icono: Wand2, grupo: 'General' },
  // El editor de orbita.site: textos, secciones y la temática de cada fecha
  // (Navidad, Hot Sale…), con vista previa y sin desplegar. En General porque es
  // la cara de Órbita hacia afuera, no la gestión de un cliente ni algo interno.
  { id: 'sitio', label: 'Sitio web', Icono: Paintbrush, grupo: 'General' },
  { id: 'negocios', label: 'Negocios', Icono: Store, grupo: 'Clientes' },
  // Pegado a Negocios: en qué etapa está cada tienda y el correo de
  // seguimiento de esa etapa, con botón de WhatsApp al número de la casilla.
  { id: 'seguimiento', label: 'Seguimiento', Icono: HeartHandshake, grupo: 'Clientes' },
  // Pegado a Negocios: las consultas son de los clientes y se responden
  // mirando su ficha. La pastilla con las abiertas la pone el dashboard.
  { id: 'soporte', label: 'Soporte', Icono: LifeBuoy, grupo: 'Clientes' },
  { id: 'dominios', label: 'Dominios', Icono: Globe, grupo: 'Clientes' },
  { id: 'duenos', label: 'Dueños', Icono: Users, grupo: 'Clientes' },
  { id: 'descuentos', label: 'Descuentos', Icono: Ticket, grupo: 'Clientes' },
  // Al lado de Descuentos: las dos son formas de cobrarle menos a un negocio.
  // Un código descuenta el primer cobro; una campaña congela el precio varios meses.
  { id: 'campanias', label: 'Precios y campañas', Icono: Tag, grupo: 'Clientes' },
  // Primero de "Interno": es el tablero de trabajo del equipo, lo que más se
  // abre; admins y actividad son de consulta.
  { id: 'costos', label: 'Costos', Icono: DollarSign, grupo: 'Interno' },
  // Con una pastilla roja cuando Orbi está apagado (la pone el dashboard): un
  // apagón de la IA tiene que verse desde cualquier sección, no solo acá.
  { id: 'orbi', label: 'Orbi', Icono: Bot, grupo: 'Interno' },
  // Antes de Auditoría: es el plan de trabajo de los módulos nuevos (Turnos,
  // Gimnasio, Alquileres). Solo visual: sus datos viven en la web
  // (modules/superadmin/modulos/) y lo que se marca, en el navegador.
  { id: 'modulos', label: 'Módulos', Icono: Blocks, grupo: 'Interno' },
  { id: 'auditoria', label: 'Auditoría', Icono: ClipboardCheck, grupo: 'Interno' },
  { id: 'admins', label: 'Admins', Icono: ShieldCheck, grupo: 'Interno' },
  { id: 'logs', label: 'Actividad', Icono: ScrollText, grupo: 'Interno' },
  // Correo: escribirle a alguien de afuera con la plantilla de Órbita. Al lado,
  // el testeo de los emails automáticos (antes "Emails", que se confundía).
  { id: 'correo', label: 'Correo', Icono: Send, grupo: 'Interno' },
  { id: 'testeo', label: 'Testeo de emails', Icono: Mail, grupo: 'Interno' },
  // Publicar los videos de marketing de Órbita en TikTok, desde la cuenta de la empresa.
  { id: 'marketing', label: 'Marketing', Icono: Megaphone, grupo: 'Interno' },
  // El diagrama de las plantillas de WhatsApp: qué botones tiene cada una y a dónde lleva cada botón.
  { id: 'plantillas', label: 'Plantillas', Icono: Workflow, grupo: 'Interno' },
]

// ─── Resumen ──────────────────────────────────────────────────────────────────
function TabResumen({ sinFacturacion = false }: { sinFacturacion?: boolean }) {
  const { data, error } = useFetch(() => platformApi.overview(), [])
  // Un solo rango para toda la pantalla: antes había un selector adentro de
  // cada tarjeta y los dos gráficos podían quedar mirando períodos distintos,
  // que es la forma más fácil de sacar una conclusión equivocada.
  const [range, setRange] = useRange(30)
  const { data: growth, loading: cargandoGrowth } = useFetch(() => platformApi.growthSeries(range), [range])
  // Sin facturación (rol de marketing) no se piden los ingresos ni las suscripciones: el servidor se las niega.
  const { data: revenue, loading: cargandoRevenue } = useFetch(() => (sinFacturacion ? Promise.resolve(null) : platformApi.revenueSeries(range)), [range, sinFacturacion])
  const { data: subs } = useFetch(() => (sinFacturacion ? Promise.resolve(null) : platformApi.subscriptions()), [sinFacturacion])

  if (error) return <ErrorBox msg="No se pudo cargar el resumen." />
  if (!data) return <Loader />

  const topNegocios = (subs ?? [])
    .filter((s) => s.status === 'ACTIVE' && s.origin === 'PAID' && s.business)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHeader
        title="Resumen"
        subtitle={sinFacturacion ? 'Cómo viene la plataforma hoy: negocios y altas.' : 'Cómo viene la plataforma hoy: facturación, negocios y dominios.'}
        action={<RangePicker value={range} onChange={setRange} />}
      />

      <Grid>
        {!sinFacturacion && <Kpi label="Facturación mensual" value={money(data.subscriptions.mrr)} accent hint="Suma de las suscripciones pagas activas" />}
        <Kpi label="Negocios totales" value={String(data.businesses.total)} hint={`${data.businesses.active} funcionando hoy${data.businesses.test > 0 ? ` · ${data.businesses.test} de prueba aparte` : ''}`} />
        <Kpi label="Altas últimos 30 días" value={`+${data.businesses.newLast30Days}`} hint="Negocios nuevos" />
        <Kpi label="Negocios activos" value={String(data.businesses.active)} hint="Vendiendo con normalidad" />
        <Kpi label="Negocios pausados" value={String(data.businesses.paused)} hint="Su tienda no acepta pedidos" />
        <Kpi label="En borrador" value={String(data.businesses.draft)} hint="Todavía sin publicar" />
        <Kpi label="Direcciones web en uso" value={String(data.domains.subdomainsInUse)} hint="Subdominios de orbita.site ocupados" />
        <Kpi
          label="Dominios por vencer"
          value={String(data.domains.expiringSoon)}
          hint={data.domains.expiringSoon === 0 ? 'Ninguno por ahora' : 'Hay que renovarlos pronto'}
        />
      </Grid>

      <Card
        title="Altas por día"
        subtitle="Negocios nuevos y suscripciones pagas nuevas, día por día"
      >
        {!growth ? <ChartSkeleton /> : (
          <LineSeriesChart
            data={growth.series.map((p) => ({ date: p.date, negocios: p.businesses, suscripciones: p.subscriptions }))}
            series={[
              { key: 'negocios', label: 'Negocios nuevos' },
              { key: 'suscripciones', label: 'Suscripciones pagas nuevas' },
            ]}
            cargando={cargandoGrowth}
          />
        )}
      </Card>

      {!sinFacturacion && (
      <>
      <Card
        title="Ingresos por día"
        subtitle="Solo pagos ya aprobados"
      >
        {!revenue ? <ChartSkeleton /> : (
          <AreaSeriesChart
            data={revenue.series.map((p) => ({ date: p.date, value: p.amount }))}
            label="Ingresos"
            formatValue={fmtMoney}
            cargando={cargandoRevenue}
          />
        )}
      </Card>

      <Card title="Los que más facturan" subtitle="Negocios con suscripción paga activa, de mayor a menor" noPad>
        {!subs ? <Loader /> : topNegocios.length === 0 ? (
          <Empty text="Todavía no hay suscripciones pagas activas." />
        ) : (
          <Table
            head={['Negocio', 'Plan', 'Por mes', 'Vence el']}
            alignRight={[2, 3]}
            rows={topNegocios.map((s) => ({
              key: s.businessId,
              cells: [
                <span key="n" style={{ fontWeight: 600, color: 'var(--color-text)' }}>{s.business!.name}</span>,
                humanize(s.plan, PLAN_LABELS),
                <span key="m" style={{ fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{money(s.amount)}</span>,
                date(s.currentPeriodEnd),
              ],
            }))}
          />
        )}
      </Card>

      <Row2>
        {/* El estado de una suscripción SÍ significa bien/mal, así que acá el
            color es de estado. En los otros repartos la categoría es solo
            identidad, y todas las barras van del mismo color: el largo ya
            codifica la magnitud, teñirlas además sería decir dos veces lo
            mismo y gastar el único canal libre. */}
        <Card title="Suscripciones por estado">
          <BarDistribution items={repartoConEstado(data.subscriptions.byStatus, SUB_STATUS_LABELS)} />
        </Card>
        <Card title="Suscripciones por origen">
          <BarDistribution items={reparto(data.subscriptions.byOrigin, SUB_ORIGIN_LABELS)} />
        </Card>
      </Row2>
      </>
      )}

      <Row2>
        <Card title="Negocios por modo" subtitle="Vidriera (solo catálogo) o checkout (venden y cobran online)">
          <BarDistribution items={reparto(data.businesses.byMode, MODE_LABELS)} />
        </Card>
        <Card title="Negocios por rubro" subtitle="Los rubros con más negocios">
          <BarDistribution
            items={data.businesses.byIndustry.map((r) => ({ label: r.industry, value: r.count }))}
            maxItems={8}
          />
        </Card>
      </Row2>
    </div>
  )
}

// ─── Negocios ─────────────────────────────────────────────────────────────────
function TabNegocios() {
  const router = useRouter()
  const { user } = useAuth()
  const puedeCrear = user?.type === 'platform_admin' && user.admin.role === 'SUPERADMIN'
  const [creando, setCreando] = useState(false)
  // Al cerrar el alta se vuelve a pedir la lista: el negocio nuevo tiene que estar.
  const [vuelta, setVuelta] = useState(0)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const [tipo, setTipo] = useState<TipoDeNegocios>('reales')
  const [modulo, setModulo] = useState<ModuloNegocio | null>(null)
  const { data, error } = useFetch(() => platformApi.businesses({ search: debounced, tipo, modulo: modulo ?? undefined, limit: 50 }), [debounced, tipo, modulo, vuelta])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Negocios"
        subtitle={tipo === 'reales'
          ? 'Los negocios de clientes. Hacé clic en una fila para ver su detalle.'
          : 'Negocios de prueba del equipo y la demo: siguen funcionando, pero no cuentan en ninguna métrica.'}
        // El alta pública todavía no abre Alquileres: para probarlo se crea desde acá. Solo el superadmin (la API lo exige).
        action={puedeCrear && <button type="button" onClick={() => setCreando(true)} style={{ ...btnPrimary, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Plus size={15} strokeWidth={2} aria-hidden /> Crear negocio de Alquileres</button>}
      />
      {creando && <CrearNegocioAlquileres onCerrar={() => { setCreando(false); setVuelta((v) => v + 1) }} />}

      <div role="tablist" aria-label="Tipo de negocios" style={{ display: 'flex', gap: 6 }}>
        {([['reales', 'Reales', data?.tipos?.reales], ['pruebas', 'De prueba', data?.tipos?.pruebas]] as const).map(([k, label, n]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tipo === k}
            onClick={() => setTipo(k)}
            className="ds-hover"
            style={{
              padding: '7px 14px', borderRadius: 999, fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
              border: '1px solid var(--color-border)',
              background: tipo === k ? 'var(--color-text)' : 'transparent',
              color: tipo === k ? 'var(--color-bg)' : 'var(--color-muted)',
            }}
          >
            {label}{n !== undefined ? ` · ${n}` : ''}
          </button>
        ))}
      </div>

      {/* Los módulos que están por salir, separados de las tiendas. Un filtro secundario: texto, sin pastillas. */}
      <div role="tablist" aria-label="Módulo" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: -8 }}>
        {([null, ...MODULOS_NEGOCIO] as const).map((m) => {
          const n = m ? data?.modulos?.[m] : undefined
          const activo = modulo === m
          return (
            <button
              key={m ?? 'todos'}
              role="tab"
              aria-selected={activo}
              onClick={() => setModulo(m)}
              className="ds-hover"
              style={{
                padding: '5px 10px', borderRadius: 8, fontSize: 13, cursor: 'pointer', border: 'none',
                background: activo ? 'var(--color-surface-alt)' : 'transparent',
                color: activo ? 'var(--color-text)' : 'var(--color-muted)', fontWeight: activo ? 600 : 500,
              }}
            >
              {m ? NOMBRE_MODULO[m] : 'Todos'}
              {n !== undefined && <span style={{ marginLeft: 6, fontFamily: '"Geist Mono", monospace', color: 'var(--color-subtle)' }}>{n}</span>}
            </button>
          )
        })}
      </div>

      <div style={{ position: 'relative', width: '100%', maxWidth: 440 }}>
        <Search size={16} strokeWidth={1.75} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)', pointerEvents: 'none' }} />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre, dirección web o rubro…"
          className="ds-field"
          style={{ ...inputStyle, width: '100%', paddingLeft: 38 }}
        />
      </div>

      {error ? (
        <ErrorBox msg="No se pudo cargar la lista de negocios." />
      ) : !data ? (
        <Loader />
      ) : (
        <Card noPad>
          <Table
            head={['Negocio', 'Módulo', 'Dueño', 'Estado', 'Suscripción', 'Productos', 'Pedidos', 'Clientes']}
            alignRight={[5, 6, 7]}
            rows={data.data.map((b) => ({
              key: b.id,
              onClick: () => router.push(`/superadmin/negocios/${b.id}`),
              cells: [
                <div key="n">
                  <div style={{ fontWeight: 600, color: 'var(--color-text)', marginBottom: 2 }}>{b.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace' }}>
                    {b.subdomain}.orbita.site{b.customDomain ? ` · ${b.customDomain}` : ''}
                  </div>
                </div>,
                <span key="m" style={{ color: b.modulo === 'TIENDA' ? 'var(--color-muted)' : 'var(--color-text)' }}>{NOMBRE_MODULO[b.modulo] ?? 'Tienda'}</span>,
                b.owner ? (
                  <div key="o">
                    <div style={{ color: 'var(--color-text)', marginBottom: 2 }}>{b.owner.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{b.owner.email}</div>
                  </div>
                ) : <span key="o" style={{ color: 'var(--color-subtle)' }}>Sin dueño</span>,
                <StatusBadge key="s" status={b.status} />,
                b.subscription ? <SubBadge key="sub" status={b.subscription.status} origin={b.subscription.origin} /> : <Chip key="sub" text="Sin suscripción" tone="gray" />,
                <Num key="p" n={b.counts.products} />,
                <Num key="pe" n={b.counts.orders} />,
                <Num key="c" n={b.counts.customers} />,
              ],
            }))}
          />
          <div style={{ padding: '12px 18px', fontSize: 12.5, color: 'var(--color-muted)', borderTop: '1px solid var(--color-border)' }}>
            {data.total === 1 ? '1 negocio' : `${data.total} negocios`}{tipo === 'pruebas' ? ' de prueba' : ''}{modulo ? ` de ${NOMBRE_MODULO[modulo]}` : ''}{data.total > data.data.length ? ` · se muestran los primeros ${data.data.length}` : ''}
          </div>
        </Card>
      )}
    </div>
  )
}

const MODULOS_NEGOCIO: ModuloNegocio[] = ['TIENDA', 'TURNOS', 'ALQUILERES', 'GIMNASIO', 'POS']
const NOMBRE_MODULO: Record<ModuloNegocio, string> = { TIENDA: 'Tienda', TURNOS: 'Turnos', ALQUILERES: 'Alquileres', GIMNASIO: 'Gimnasio', POS: 'POS' }

// El backend devuelve los repartos como {clave: cantidad}. Acá se traducen las
// claves y se ordenan de mayor a menor, que es como se leen: primero lo que más
// pesa.
function reparto(map: Record<string, number>, labels?: Record<string, string>) {
  return Object.entries(map)
    .map(([k, v]) => ({ label: labels?.[k] ?? k, value: v }))
    .sort((a, b) => b.value - a.value)
}

const TONO_SUB_ESTADO: Record<string, string> = {
  ACTIVE: 'var(--color-success)',
  PAST_DUE: 'var(--color-warning)',
  SUSPENDED: 'var(--color-error)',
  CANCELLED: 'var(--color-subtle)',
}
function repartoConEstado(map: Record<string, number>, labels?: Record<string, string>) {
  return Object.entries(map)
    .map(([k, v]) => ({ label: labels?.[k] ?? k, value: v, tono: TONO_SUB_ESTADO[k] ?? 'var(--chart-1)' }))
    .sort((a, b) => b.value - a.value)
}

// Número de tabla: alineado a la derecha y en la mono del panel, para que las
// columnas de conteo se lean como una columna y no como texto suelto.
function Num({ n }: { n: number }) {
  return <span style={{ fontFamily: '"Geist Mono", monospace', color: n === 0 ? 'var(--color-subtle)' : 'var(--color-text)', fontWeight: 500 }}>{n.toLocaleString('es-AR')}</span>
}

// ─── Dominios ─────────────────────────────────────────────────────────────────
function TabDominios() {
  const { data, error } = useFetch(() => platformApi.domains(), [])
  if (error) return <ErrorBox msg="No se pudieron cargar los dominios." />
  if (!data) return <Loader />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Dominios"
        subtitle="Las direcciones web de cada negocio: las propias que compraron o vincularon, y las de orbita.site."
      />

      <Card
        title="Dominios propios"
        subtitle="Comprados a través de Órbita o vinculados por el negocio"
        action={<Chip text={`${data.customDomains.length}`} tone="gray" />}
        noPad
      >
        {data.customDomains.length === 0 ? <Empty text="Todavía ningún negocio tiene un dominio propio." /> : (
          <Table
            head={['Dominio', 'Negocio', 'Origen', 'Estado', 'Certificado SSL', 'Vence el']}
            alignRight={[5]}
            rows={data.customDomains.map((d) => ({
              key: d.domain,
              cells: [
                <span key="d" style={{ fontFamily: '"Geist Mono", monospace', fontWeight: 600, color: 'var(--color-text)' }}>{d.domain}</span>,
                d.businessName,
                <Pill key="o" text={humanize(d.source, DOMAIN_SOURCE_LABELS)} tone={d.source === 'PURCHASED' ? 'blue' : 'gray'} />,
                <Chip key="st" text={humanize(d.status, DOMAIN_STATUS_LABELS)} tone={toneEstado(d.status)} dot title={`Estado en el sistema: ${d.status}`} />,
                <Chip key="ssl" text={humanize(d.sslStatus, SSL_LABELS)} tone={toneEstado(d.sslStatus)} dot title={`Estado en el sistema: ${d.sslStatus}`} />,
                d.expiresAt ? date(d.expiresAt) : <span key="v" style={{ color: 'var(--color-subtle)' }}>Sin vencimiento</span>,
              ],
            }))}
          />
        )}
      </Card>

      <Card
        title="Direcciones en orbita.site"
        subtitle="El subdominio gratuito que recibe cada negocio al crearse"
        action={<Chip text={`${data.subdomains.length}`} tone="gray" />}
        noPad
      >
        <Table
          head={['Dirección', 'Negocio', 'Modo', 'Estado']}
          rows={data.subdomains.map((s) => ({
            key: s.subdomain,
            cells: [
              <span key="s" style={{ fontFamily: '"Geist Mono", monospace', color: 'var(--color-text)' }}>{s.fullHost}</span>,
              s.businessName,
              humanize(s.mode, MODE_LABELS),
              <StatusBadge key="st" status={s.status} />,
            ],
          }))}
        />
      </Card>
    </div>
  )
}

// Tono del chip según el estado crudo del backend: verde si está todo bien,
// ámbar si está en trámite, rojo si falló.
function toneEstado(estado: string): 'green' | 'amber' | 'red' | 'gray' {
  if (estado === 'ACTIVE') return 'green'
  if (['PENDING', 'VERIFYING', 'PROVISIONING'].includes(estado)) return 'amber'
  if (['FAILED', 'EXPIRED', 'SUSPENDED'].includes(estado)) return 'red'
  return 'gray'
}

// ─── Dueños ───────────────────────────────────────────────────────────────────
function TabDuenos() {
  const { data, error } = useFetch(() => platformApi.owners(), [])
  if (error) return <ErrorBox msg="No se pudieron cargar los dueños." />
  if (!data) return <Loader />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Dueños"
        subtitle="Las personas que crearon un negocio en Órbita, cómo escribirles y su último ingreso al panel."
      />
      <Card noPad>
        <Table
          head={['Dueño', 'Email', 'Celular', 'Negocio', 'Último acceso']}
          alignRight={[4]}
          rows={data.map((o) => ({
            key: o.id,
            cells: [
              <span key="n" style={{ fontWeight: 600, color: 'var(--color-text)' }}>{o.name}</span>,
              <span key="e" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--color-body)' }}>{o.email}</span>
                {!o.emailVerified && <Chip text="Sin verificar" tone="amber" />}
              </span>,
              // El teléfono que cargó en el alta. Abre WhatsApp con el número
              // ya normalizado (549 + área), escriba como lo haya escrito.
              o.phone && normalizarWhatsApp(o.phone) ? (
                <a
                  key="t"
                  href={`https://wa.me/${normalizarWhatsApp(o.phone)}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Escribirle por WhatsApp"
                  style={{ color: 'var(--color-primary)', textDecoration: 'none', fontFamily: '"Geist Mono", monospace', whiteSpace: 'nowrap' }}
                >
                  {o.phone}
                </a>
              ) : <span key="t" style={{ color: 'var(--color-subtle)' }}>Sin celular</span>,
              o.business ? (
                <div key="b">
                  <div style={{ color: 'var(--color-text)', marginBottom: 2 }}>{o.business.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace' }}>{o.business.subdomain}.orbita.site</div>
                </div>
              ) : <span key="b" style={{ color: 'var(--color-subtle)' }}>Sin negocio</span>,
              o.lastAccessAt ? date(o.lastAccessAt) : <span key="la" style={{ color: 'var(--color-subtle)' }}>Nunca entró</span>,
            ],
          }))}
        />
      </Card>
    </div>
  )
}

// ─── Admins ───────────────────────────────────────────────────────────────────
function TabAdmins({ currentAdminId }: { currentAdminId: string }) {
  const [reloadKey, setReloadKey] = useState(0)
  const [editando, setEditando] = useState<AdminRow | 'nuevo' | null>(null)
  const [desactivando, setDesactivando] = useState<AdminRow | null>(null)
  const [reactivando, setReactivando] = useState<AdminRow | null>(null)
  const [restableciendo, setRestableciendo] = useState<AdminRow | null>(null)
  const [aviso, setAviso] = useState('')
  const { data, error } = useFetch(() => platformApi.admins(), [reloadKey])
  const recargar = () => setReloadKey((k) => k + 1)

  if (error) return <ErrorBox msg="No se pudo cargar la lista de admins." />
  if (!data) return <Loader />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Admins"
        subtitle="Quién puede entrar a este panel de plataforma y con qué permisos."
        action={
          <button onClick={() => setEditando('nuevo')} className="ds-hover" style={btnPrimary}>
            <Plus size={16} strokeWidth={2} /> Nuevo admin
          </button>
        }
      />
      {aviso && (
        <div role="status" style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--color-success-bg)', color: 'var(--chip-success-fg)', fontSize: 13.5, fontWeight: 600 }}>
          {aviso}
        </div>
      )}
      <Card noPad>
        <Table
          head={['Nombre', 'Cargo', 'Email', 'Rol', 'Cómo entra', 'Último acceso', 'Estado', 'Acciones']}
          alignRight={[7]}
          rows={data.map((a) => ({
            key: a.id,
            cells: [
              <span key="n" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{a.name}</span>
                {a.id === currentAdminId && <Chip text="Vos" tone="blue" />}
              </span>,
              a.jobTitle
                ? <span key="c" style={{ color: 'var(--color-body)' }}>{a.jobTitle}</span>
                : <span key="c" style={{ color: 'var(--color-subtle)' }}>Sin cargo</span>,
              <span key="e" style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ color: 'var(--color-body)' }}>{a.email}</span>
                {a.personalEmail && <span style={{ fontSize: 11.5, color: 'var(--color-muted)' }}>Personal: {a.personalEmail}</span>}
              </span>,
              <span key="r" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {/* La cuenta de demostración va en ámbar, como su aviso: de un vistazo se ve que no es alguien del equipo. */}
                <Pill text={ROLE_LABELS[a.role] ?? a.role} tone={a.role === 'SUPERADMIN' ? 'blue' : a.role === 'REVISOR' ? 'amber' : 'gray'} />
                {a.role !== 'SUPERADMIN' && (a.permisos ?? []).map((p) => (
                  <Chip key={p} text={`+ ${NOMBRE_CORTO_DE_PERMISO[p as PermisoDePlataforma] ?? p}`} tone="violet" title="Permiso habilitado por un superadmin" />
                ))}
              </span>,
              <span key="acc" style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                {[a.hasPassword && (a.hasTempPassword ? 'Contraseña temporal' : 'Contraseña'), a.hasGoogle && 'Google'].filter(Boolean).join(' · ') || 'Todavía no configuró'}
              </span>,
              a.lastAccessAt ? date(a.lastAccessAt) : <span key="la" style={{ color: 'var(--color-subtle)' }}>Nunca entró</span>,
              <Chip key="st" text={a.isActive ? 'Activo' : 'Inactivo'} tone={a.isActive ? 'green' : 'gray'} dot />,
              <div key="acciones" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button onClick={() => setEditando(a)} className="ds-hover" style={btnGhostSm}>Editar</button>
                {a.isActive && a.id !== currentAdminId && (
                  <button onClick={() => { setAviso(''); setRestableciendo(a) }} className="ds-hover" style={btnGhostSm}>Restablecer contraseña</button>
                )}
                {!a.isActive && (
                  <button onClick={() => { setAviso(''); setReactivando(a) }} className="ds-hover" style={btnGhostSm}>Reactivar</button>
                )}
                {a.isActive && a.id !== currentAdminId && (
                  <button onClick={() => setDesactivando(a)} className="ds-hover" style={{ ...btnGhostSm, color: 'var(--color-error)', borderColor: 'var(--color-error)' }}>Desactivar</button>
                )}
              </div>,
            ],
          }))}
        />
      </Card>

      {editando && (
        <AdminFormModal
          admin={editando === 'nuevo' ? null : editando}
          onClose={() => setEditando(null)}
          onSaved={() => { setEditando(null); recargar() }}
        />
      )}
      {restableciendo && (
        <RestablecerContrasenaModal
          admin={restableciendo}
          onClose={() => setRestableciendo(null)}
          onEnviado={(enviadoA) => {
            setAviso(`Le mandamos a ${restableciendo.name} el correo de la cuenta y una contraseña temporal a ${enviadoA}.`)
            setRestableciendo(null)
            recargar()
          }}
        />
      )}
      {desactivando && (
        <ConfirmModal
          title={`¿Desactivar a ${desactivando.name}?`}
          body="No va a poder iniciar sesión hasta que lo reactives con el botón «Reactivar» de esta misma lista."
          confirmLabel="Desactivar"
          onCancel={() => setDesactivando(null)}
          onConfirm={async () => {
            await platformApi.removeAdmin(desactivando.id)
            setDesactivando(null)
            recargar()
          }}
        />
      )}
      {reactivando && (
        <ConfirmModal
          title={`¿Reactivar a ${reactivando.name}?`}
          body="Vuelve a poder iniciar sesión con su misma cuenta, rol y contraseña. Se cierran sus sesiones viejas. Si no recuerda la contraseña, restablecésela después."
          confirmLabel="Reactivar"
          onCancel={() => setReactivando(null)}
          onConfirm={async () => {
            await platformApi.reactivateAdmin(reactivando.id)
            setAviso(`${reactivando.name} quedó activo de nuevo.`)
            setReactivando(null)
            recargar()
          }}
        />
      )}
    </div>
  )
}

// Exportado solo para probarlo: el cuadro se abre con un clic, y en las pruebas no hay a quién hacérselo.
export function AdminFormModal({ admin, onClose, onSaved }: { admin: AdminRow | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(admin?.name ?? '')
  const [email, setEmail] = useState(admin?.email ?? '')
  const [role, setRole] = useState<PlatformAdminRole>(admin?.role ?? 'OPERATOR')
  const [jobTitle, setJobTitle] = useState(admin?.jobTitle ?? '')
  const [personalEmail, setPersonalEmail] = useState(admin?.personalEmail ?? '')
  const [permisos, setPermisos] = useState<string[]>(admin?.permisos ?? [])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const alternarPermiso = (p: PermisoDePlataforma) => setPermisos((actuales) => (actuales.includes(p) ? actuales.filter((x) => x !== p) : [...actuales, p]))
  // La cuenta de demostración no es del equipo: no lleva permisos y entra de otra manera.
  const esRevisor = role === 'REVISOR'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!name.trim() || !email.trim()) {
      setError('Completá el nombre y el email.')
      return
    }
    setGuardando(true)
    try {
      // A un superadmin no se le mandan permisos: ya puede todo (y la API igual se los vaciaría).
      // A la cuenta de demostración tampoco: no se le habilita nada.
      const input = { name: name.trim(), email: email.trim(), role, jobTitle: jobTitle.trim(), personalEmail: personalEmail.trim(), permisos: role === 'SUPERADMIN' || esRevisor ? [] : permisos }
      if (admin) await platformApi.updateAdmin(admin.id, input)
      else await platformApi.createAdmin(input)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  return (
    <ModalShell onClose={onClose} title={admin ? 'Editar admin' : 'Nuevo admin'}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <ErrorBox msg={error} />}
        <Field label="Nombre y apellido">
          <input value={name} onChange={(e) => setName(e.target.value)} className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Cargo (opcional)">
          {/* Es lo que ve el negocio cuando esta persona responde en Soporte:
              "Ale Pérez · CEO de Órbita". Sin cargo, "Soporte de Órbita". */}
          <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={40} placeholder="CEO, CTO, CPO, Soporte…" className="ds-field" style={inputStyle} />
          <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--color-muted)' }}>Así firma las respuestas de Soporte: {name.trim() || 'Nombre'} · {jobTitle.trim() ? `${jobTitle.trim()} de Órbita` : 'Soporte de Órbita'}</p>
        </Field>
        <Field label="Email">
          {/* El backend no soporta cambiar el email de un admin existente. */}
          <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!admin} className="ds-field" style={{ ...inputStyle, opacity: admin ? 0.6 : 1 }} />
        </Field>
        <Field label="Correo personal (opcional)" hint="A este correo (Gmail, etc.) viaja la contraseña temporal cuando la restablecés, y también el código de acceso al panel, además del correo de la cuenta.">
          <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} placeholder="nombre@gmail.com" autoComplete="off" className="ds-field" style={inputStyle} />
        </Field>
        {/* La ayuda aparece al elegirlo: es el único rol que no es de alguien del equipo, y hay que saber qué se está creando. */}
        <Field label="Rol" hint={esRevisor ? 'Es la cuenta que se les da a Apple y a Google para revisar la app. Entra sin el código por mail, ve negocios y consultas de ejemplo y no puede leer ni cambiar nada real.' : undefined}>
          <select value={role} onChange={(e) => setRole(e.target.value as PlatformAdminRole)} className="ds-field" style={inputStyle}>
            <option value="OPERATOR">Operador</option>
            <option value="MARKETING">Marketing (Marketing, Correo, Resumen y el contacto de los negocios)</option>
            <option value="SUPERADMIN">Super administrador</option>
            <option value="REVISOR">Revisor de las tiendas (demostración)</option>
          </select>
        </Field>
        <fieldset style={{ margin: 0, padding: 0, border: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ padding: 0, marginBottom: 7, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Permisos extra</legend>
          {role === 'SUPERADMIN' ? (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>Un super administrador ya puede todo: no necesita permisos extra.</p>
          ) : esRevisor ? (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>La cuenta de demostración no lleva permisos extra: no es de alguien del equipo.</p>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>
                Lo que le habilitás a esta persona además de lo de su rol. Se lo podés sacar cuando quieras: deja de valer al instante.
              </p>
              {PERMISOS_DE_PLATAFORMA.map((p) => {
                const activo = permisos.includes(p.id)
                return (
                  <label key={p.id} className="ds-hover" style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 10, border: `1px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`, background: activo ? 'var(--color-primary-bg)' : 'var(--color-bg)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={activo} onChange={() => alternarPermiso(p.id)} style={{ marginTop: 2, width: 16, height: 16, accentColor: 'var(--color-primary)', flexShrink: 0 }} />
                    <span>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{p.nombre}</span>
                      <span style={{ display: 'block', marginTop: 2, fontSize: 12, fontWeight: 400, color: 'var(--color-muted)', lineHeight: 1.45 }}>{p.detalle}</span>
                    </span>
                  </label>
                )
              })}
            </>
          )}
        </fieldset>
        {/* A las tiendas se les pasa un usuario y una contraseña, y la temporal obliga a elegir otra al entrar: si se
            les diera esa, quien revisa en una tienda dejaría afuera a quien revisa en la otra. */}
        {!admin && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted)' }}>
            {esRevisor
              ? 'Sin contraseña inicial: creásela después con "Restablecer contraseña" y entrá una vez con esa temporal para elegir la definitiva. Esa es la que se les pasa a las tiendas.'
              : 'Sin contraseña inicial: entra vinculando su cuenta de Google en el primer login, o la creás después con "Restablecer contraseña" (le llega por mail).'}
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando} className="ds-hover" style={btnPrimary}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </ModalShell>
  )
}

// Restablecer la contraseña de otro admin: se genera una temporal y se le manda por mail a su correo personal, junto con
// el correo de la cuenta. La contraseña no se muestra acá: la ve solo quien recibe el mail.
function RestablecerContrasenaModal({ admin, onClose, onEnviado }: { admin: AdminRow; onClose: () => void; onEnviado: (enviadoA: string) => void }) {
  const [personalEmail, setPersonalEmail] = useState(admin.personalEmail ?? '')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!personalEmail.trim()) {
      setError('Escribí el correo personal de esta persona.')
      return
    }
    setEnviando(true)
    try {
      const res = await platformApi.resetAdminPassword(admin.id, personalEmail.trim())
      onEnviado(res.enviadoA)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.')
      setEnviando(false)
    }
  }

  return (
    <ModalShell onClose={onClose} title={`Restablecer la contraseña de ${admin.name}`}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <ErrorBox msg={error} />}
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.55 }}>
          Le generamos una contraseña temporal y se la mandamos por mail junto con su correo de la cuenta (<strong>{admin.email}</strong>). Al entrar, el panel le pide elegir una propia. La temporal vence a las 72 horas y cierra sus sesiones abiertas.
        </p>
        <Field label="Correo personal al que se envía" hint="Se guarda en su cuenta: también recibe ahí el código de acceso al panel.">
          <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} placeholder="nombre@gmail.com" autoComplete="off" autoFocus className="ds-field" style={inputStyle} />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={enviando} className="ds-hover" style={btnPrimary}>{enviando ? 'Enviando…' : 'Enviar contraseña'}</button>
        </div>
      </form>
    </ModalShell>
  )
}

// Pantalla que reemplaza al panel mientras el admin tiene una contraseña temporal: "Contraseña actual" es la temporal.
function ElegirContrasena({ email, onListo, onSalir }: { email: string; onListo: () => void; onSalir: () => void }) {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (nueva.length < 8) { setError('La contraseña nueva tiene que tener al menos 8 caracteres.'); return }
    if (nueva !== confirmar) { setError('Las contraseñas nuevas no coinciden.'); return }
    if (nueva === actual) { setError('Elegí una contraseña distinta de la temporal.'); return }
    setGuardando(true)
    try {
      await platformApi.changeOwnPassword(actual, nueva)
      onListo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña. Intentá de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <ModalShell title="Elegí tu contraseña" onClose={onSalir} cerrarAlClickAfuera={false}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.55 }}>
          Entraste con una contraseña temporal ({email}). Elegí una propia para seguir usando el panel: en &quot;Contraseña actual&quot; va la temporal que te mandamos por mail.
        </p>
        {error && <ErrorBox msg={error} />}
        <Field label="Contraseña actual (la temporal)">
          <input type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" autoFocus className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Contraseña nueva">
          <input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Mínimo 8 caracteres" autoComplete="new-password" className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Repetí la contraseña nueva">
          <input type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" className="ds-field" style={inputStyle} />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onSalir} className="ds-hover" style={btnGhost}>Cerrar sesión</button>
          <button type="submit" disabled={guardando || !actual || !nueva || !confirmar} className="ds-hover" style={btnPrimary}>{guardando ? 'Guardando…' : 'Guardar contraseña'}</button>
        </div>
      </form>
    </ModalShell>
  )
}

// ─── Logs de auditoría ─────────────────────────────────────────────────────────
function TabLogs() {
  const [adminId, setAdminId] = useState('')
  const [action, setAction] = useState('')
  const [businessId, setBusinessId] = useState('')
  const { data: admins } = useFetch(() => platformApi.admins(), [])
  const { data: businesses } = useFetch(() => platformApi.businesses({ limit: 100 }), [])
  const { data, error } = useFetch(
    () => platformApi.logs({ adminId: adminId || undefined, action: action || undefined, businessId: businessId || undefined, limit: 50 }),
    [adminId, action, businessId],
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Registro de actividad"
        subtitle="Todo lo que hicieron los admins sobre los negocios, con fecha y responsable."
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: 'var(--color-muted)', fontWeight: 500 }}>Filtrar por</span>
        <select value={adminId} onChange={(e) => setAdminId(e.target.value)} className="ds-field" style={{ ...inputStyle, minWidth: 200 }}>
          <option value="">Todos los admins</option>
          {(admins ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="ds-field" style={{ ...inputStyle, minWidth: 200 }}>
          <option value="">Todas las acciones</option>
          {Object.entries(ACTION_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select value={businessId} onChange={(e) => setBusinessId(e.target.value)} className="ds-field" style={{ ...inputStyle, minWidth: 220 }}>
          <option value="">Todos los negocios</option>
          {(businesses?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {error ? (
        <ErrorBox msg="No se pudieron cargar los logs." />
      ) : !data ? (
        <Loader />
      ) : (
        <Card noPad>
          <Table
            head={['Cuándo', 'Quién', 'Qué hizo', 'Negocio', 'Detalle']}
            rows={data.data.map((l: LogRow) => ({
              key: l.id,
              cells: [
                <span key="f" style={{ fontSize: 13, color: 'var(--color-body)', whiteSpace: 'nowrap' }}>{dateTime(l.createdAt)}</span>,
                <span key="a" style={{ color: 'var(--color-text)', fontWeight: 500 }}>{l.admin.name}</span>,
                <Pill key="ac" text={ACTION_LABELS[l.action] ?? l.action} tone="blue" />,
                l.businessName ?? <span key="n" style={{ color: 'var(--color-subtle)' }}>-</span>,
                <DetalleLog key="d" details={l.details} />,
              ],
            }))}
          />
          <div style={{ padding: '12px 18px', fontSize: 12.5, color: 'var(--color-muted)', borderTop: '1px solid var(--color-border)' }}>
            {data.total === 1 ? '1 movimiento' : `${data.total} movimientos`}{data.total > data.data.length ? ` · se muestran los últimos ${data.data.length}` : ''}
          </div>
        </Card>
      )}
    </div>
  )
}

// El detalle del log venía del backend como un objeto suelto y se mostraba con
// JSON.stringify — llaves, comillas y nombres en inglés en el medio de la
// tabla. Acá se abre en "Etiqueta: valor", que es lo mismo pero legible.
const DETAIL_LABELS: Record<string, string> = {
  reason: 'Motivo',
  grantReason: 'Motivo',
  currentPeriodEnd: 'Vigente hasta',
  name: 'Nombre',
  email: 'Email',
  role: 'Rol',
  plan: 'Plan',
  amount: 'Monto',
  status: 'Estado',
}

// Valores conocidos que pueden aparecer dentro del detalle de un log.
const VALORES_DETALLE: Record<string, string> = {
  ...ROLE_LABELS,
  ...SUB_STATUS_LABELS,
  ...PLAN_LABELS,
}

function DetalleLog({ details }: { details: unknown }) {
  if (!details || typeof details !== 'object') return <span style={{ color: 'var(--color-subtle)' }}>-</span>
  const entradas = Object.entries(details as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (entradas.length === 0) return <span style={{ color: 'var(--color-subtle)' }}>-</span>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 12.5 }}>
      {entradas.map(([k, v]) => {
        const crudo = typeof v === 'object' ? JSON.stringify(v) : String(v)
        // Las fechas ISO llegan como string largo; se muestran en formato local.
        const esFecha = /^\d{4}-\d{2}-\d{2}T/.test(crudo)
        // Los valores también se traducen, no solo la etiqueta: si no, el
        // detalle terminaba diciendo "Rol: SUPERADMIN".
        const valor = esFecha ? date(crudo) : humanize(crudo, VALORES_DETALLE)
        return (
          <div key={k}>
            <span style={{ color: 'var(--color-muted)' }}>{DETAIL_LABELS[k] ?? k}: </span>
            <span style={{ color: 'var(--color-body)' }}>{valor}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Testeo (RBT-607) ───────────────────────────────────────────────────────
// Preview de las 15 plantillas de email (+ variantes con/sin datos
// opcionales) con datos ficticios, y un botón para mandarse una prueba real
// — pedido de Ale 16/08 tras el rediseño visual, para poder chequear cómo se
// ven sin tener que disparar un flujo real (pedido, invitación, etc.).
function TabTesteo() {
  const { data: templates, error } = useFetch(() => platformApi.mailTemplates(), [])
  const [selected, setSelected] = useState<string | null>(null)
  const { data: preview } = useFetch(
    () => (selected ? platformApi.mailPreview(selected) : Promise.resolve(null)),
    [selected],
  )
  const [to, setTo] = useState('')
  const [sending, setSending] = useState(false)
  const [sendMsg, setSendMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (templates && !selected && templates.length > 0) setSelected(templates[0].id)
  }, [templates, selected])

  async function enviarPrueba() {
    if (!selected) return
    if (!to.trim() || !to.includes('@')) {
      setSendMsg({ ok: false, text: 'Escribí un email válido.' })
      return
    }
    setSending(true)
    setSendMsg(null)
    try {
      const { sent } = await platformApi.sendMailTest(selected, to.trim())
      setSendMsg(sent ? { ok: true, text: `Enviado a ${to.trim()}.` } : { ok: false, text: 'El proveedor de email rechazó el envío.' })
    } catch (err) {
      setSendMsg({ ok: false, text: err instanceof Error ? err.message : 'No se pudo enviar.' })
    } finally {
      setSending(false)
    }
  }

  if (error) return <ErrorBox msg="No se pudo cargar la lista de plantillas." />
  if (!templates) return <Loader />

  const grupos: MailTemplateRow['group'][] = ['Cuenta', 'Equipo', 'Pedidos', 'Plataforma']

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Testeo de emails"
        subtitle="Mirá cómo le llega cada email a un cliente, con datos de ejemplo, y mandate una prueba real para verlo en tu bandeja."
      />
      <div className="sa-testeo" style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 20, alignItems: 'start' }}>
        <style>{`@media (max-width: 860px) { .sa-testeo { grid-template-columns: minmax(0,1fr) !important; } }`}</style>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 14, boxShadow: 'var(--shadow-card)' }}>
          {grupos.map((g) => {
            const items = templates.filter((t) => t.group === g)
            if (items.length === 0) return null
            return (
              <div key={g}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--color-subtle)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 7, paddingLeft: 10 }}>{g}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {items.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => { setSelected(t.id); setSendMsg(null) }}
                      className="ds-hover"
                      style={{
                        textAlign: 'left', border: 'none', cursor: 'pointer', borderRadius: 8, padding: '9px 10px',
                        fontSize: 13, lineHeight: 1.35, fontFamily: 'inherit',
                        background: selected === t.id ? 'var(--color-primary-bg)' : 'transparent',
                        color: selected === t.id ? 'var(--color-primary)' : 'var(--color-body)',
                        fontWeight: selected === t.id ? 700 : 500,
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title={preview?.subject ?? 'Cargando…'} subtitle="Así se ve el asunto y el cuerpo del email">
            {!preview ? <Loader /> : (
              <iframe
                title="Preview del email"
                srcDoc={preview.html}
                style={{ width: '100%', maxWidth: 600, height: 700, border: '1px solid var(--color-border)', borderRadius: 12, display: 'block', margin: '0 auto', background: '#fff' }}
              />
            )}
          </Card>

          <Card title="Enviar una prueba" subtitle="Llega un email real, con datos de ejemplo, a la dirección que pongas">
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                placeholder="tu@email.com"
                className="ds-field"
                style={{ ...inputStyle, flex: 1, minWidth: 220 }}
              />
              <button onClick={enviarPrueba} disabled={sending || !selected} className="ds-hover" style={btnPrimary}>
                {sending ? 'Enviando…' : 'Enviar prueba'}
              </button>
            </div>
            {sendMsg && (
              <p style={{ margin: '12px 0 0', fontSize: 13, fontWeight: 500, color: sendMsg.ok ? 'var(--color-success)' : 'var(--color-error)' }}>{sendMsg.text}</p>
            )}
            <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.5 }}>
              Se manda igual que un email de verdad (con reintentos y queda registrado en Actividad), así podés chequear cómo se ve en Gmail, Outlook y demás.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}
