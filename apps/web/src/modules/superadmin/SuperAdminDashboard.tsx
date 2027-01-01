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
import { Plus, ChevronRight, MessageCircle } from 'lucide-react'
import { SuperAdminShell, type ItemNav } from './Shell'
import { Horizonte } from './Horizonte'
import { ICONOS } from './iconos'
import { TabDescuentos } from './Descuentos'
import { TabCampanias } from './Campanias'
import { TabWizard } from './Wizard'
import { TabAuditoria } from './Auditoria'
import { TabModulos } from './Modulos'
import CrearNegocioAlquileres from './CrearNegocioAlquileres'
import CrearNegocioTurnos from './CrearNegocioTurnos'
import { TabSoporte } from './Soporte'
import { TabCostos } from './Costos'
import { TabOrbi } from './Orbi'
import { TabCorreo } from './Correo'
import { TabMarketing } from './Marketing'
import { TabPlantillas } from './Plantillas'
import { TabSeguimiento } from './Seguimiento'
import { TabCartera } from './Cartera'
import { TabSitio } from './sitio/Sitio'
import { NOMBRE_CORTO_DE_PERMISO, PERMISOS_DE_PLATAFORMA, tienePermiso, type PermisoDePlataforma } from './permisos'
import {
  useFetch, Row2, Card, Table, StatusBadge, SubBadge, Pill, Chip, Avatar, Quien, Solapas, Segmentos, Buscador,
  Loader, ErrorBox, Empty, ModalShell, Field, ConfirmModal, PageHeader,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
  money, date, dateTime, ROLE_LABELS, ACTION_LABELS,
  humanize, contar, conMayuscula, MODE_LABELS, DOMAIN_SOURCE_LABELS, DOMAIN_STATUS_LABELS, SSL_LABELS,
  SUB_ORIGIN_LABELS, SUB_STATUS_LABELS, PLAN_LABELS, Cifra,
} from './ui'
import { BarSeriesChart, BarDistribution, BarraApilada, ChartSkeleton, RangePicker, useRange, fmtMoney, fmtMoneyCorto, cadaBarra } from './charts'

// Panel de plataforma (super admin) — apex orbita.site/superadmin.

const ES_TAB = (v: unknown): v is Tab => typeof v === 'string' && NAV.some((n) => n.id === v)

// El rol de marketing ve solo estas secciones (el servidor además le cierra todo lo demás, aunque llame a la API a mano).
// De los negocios ve la cartera (plan, pago, armado y contacto, sin plata), no la lista de siempre ni la ficha. De
// WhatsApp, cómo es el recorrido (Plantillas) y la lista de leads, no quién escribe (29/12/2026).
const SECCIONES_DE_MARKETING: Tab[] = ['resumen', 'clientes', 'marketing', 'plantillas', 'correo', 'wizard']
/**
 * La sección que le toca a esa persona cuando pide otra. Hoy, una sola: a marketing «negocios» (un enlace viejo, el
 * aviso de un negocio nuevo en el teléfono) le abre la cartera, que es lo que ve de los negocios.
 */
export const seccionDelRol = (rol: string | undefined, seccion: unknown): unknown => (rol === 'MARKETING' && seccion === 'negocios' ? 'clientes' : seccion)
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
  const pedida = seccionDelRol(rol, router.query.seccion)
  const tab: Tab = ES_TAB(pedida) && visibles.some((n) => n.id === pedida) ? pedida : 'resumen'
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
      {tab === 'resumen' && <TabResumen sinFacturacion={user.admin.role === 'MARKETING'} abiertas={abiertas} puedeVer={(t) => visibles.some((n) => n.id === t)} onIr={setTab} />}
      {tab === 'wizard' && <TabWizard puedeAbrirModulos={user.admin.role === 'SUPERADMIN'} />}
      {/* Publicar es de superadmin, o de quien tenga el permiso «sitio»; el operador solo mira (lo mismo que exige la API). */}
      {tab === 'sitio' && <TabSitio puedeEditar={tienePermiso(user.admin, 'sitio')} />}
      {tab === 'negocios' && <TabNegocios />}
      {/* La ficha de cada negocio es de superadmin y operador: marketing ve el detalle de la cartera y nada más. */}
      {tab === 'clientes' && (
        <TabCartera
          conFicha={user.admin.role !== 'MARKETING'}
          puedeEscribir={user.admin.role !== 'OPERATOR'}
          adminEmail={user.admin.email}
          onVerWizard={visibles.some((n) => n.id === 'wizard') ? () => setTab('wizard') : undefined}
        />
      )}
      {tab === 'seguimiento' && <TabSeguimiento puedeEnviar={user.admin.role === 'SUPERADMIN'} />}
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
      {tab === 'correo' && (
        <TabCorreo
          puedeEnviar={user.admin.role !== 'OPERATOR'}
          puedeEditarCasillas={user.admin.role === 'SUPERADMIN'}
          adminEmail={user.admin.email}
          onIrACartera={visibles.some((n) => n.id === 'clientes') ? () => setTab('clientes') : undefined}
        />
      )}
      {/* Los leads los lleva el superadmin y marketing los lee. El WhatsApp de la empresa es solo de superadmin: el operador nunca lo vio y a marketing se le cerró. */}
      {tab === 'marketing' && <TabMarketing puedePublicar={user.admin.role !== 'OPERATOR'} puedeVerLeads={user.admin.role !== 'OPERATOR'} puedeEditarLeads={user.admin.role === 'SUPERADMIN'} verWhatsapp={user.admin.role !== 'MARKETING'} puedeEditarSocios={user.admin.role === 'SUPERADMIN'} />}
      {tab === 'plantillas' && <TabPlantillas />}
      {tab === 'testeo' && <TabTesteo />}
    </SuperAdminShell>
  )
}

export type Tab = 'plantillas' | 'resumen' | 'wizard' | 'negocios' | 'clientes' | 'seguimiento' | 'soporte' | 'dominios' | 'duenos' | 'descuentos' | 'campanias' | 'modulos' | 'auditoria' | 'admins' | 'logs' | 'testeo' | 'costos' | 'orbi' | 'correo' | 'marketing' | 'sitio'
// Las mismas secciones de siempre, agrupadas por lo que se va a hacer: atender
// a los clientes, cobrar, salir a buscar más, construir el producto y manejar el
// equipo. Dentro de cada grupo, primero lo que más se abre. `barra` es el lugar
// en la barra de abajo del celular: entran las cuatro primeras que esa persona ve.
export const NAV: ItemNav<Tab>[] = [
  { id: 'resumen', label: 'Resumen', Icono: ICONOS.resumen, grupo: '', barra: 1 },

  { id: 'negocios', label: 'Negocios', Icono: ICONOS.negocios, grupo: 'Clientes', barra: 2 },
  // Los mismos negocios, mirados de otra manera: qué plan tienen, si pagan y renovaron, cómo vienen armando y cómo
  // contactarlos. Es lo que ve marketing en lugar de Negocios: por eso su lugar en la barra del celular va después de
  // las cuatro del resto del equipo (no les saca ninguna) y antes de Marketing. En pantalla se llama «Clientes» (acá y
  // en el título de Cartera.tsx); en el código es la cartera: Cartera.tsx, carteraFilas.ts y GET /platform/cartera. Los
  // comentarios hablan de la cartera, así un cambio de nombre toca solo lo que se ve.
  { id: 'clientes', label: 'Clientes', Icono: ICONOS.cartera, grupo: 'Clientes', barra: 4.5 },
  // Las consultas son de los clientes y se responden mirando su ficha. La pastilla con las abiertas la pone el dashboard.
  { id: 'soporte', label: 'Soporte', Icono: ICONOS.soporte, grupo: 'Clientes', barra: 3 },
  // En qué etapa está cada tienda y el mensaje de esa etapa, que sale del WhatsApp de Órbita al celular del dueño.
  { id: 'seguimiento', label: 'Seguimiento', Icono: ICONOS.seguimiento, grupo: 'Clientes' },
  { id: 'duenos', label: 'Dueños', Icono: ICONOS.duenos, grupo: 'Clientes' },
  { id: 'dominios', label: 'Dominios', Icono: ICONOS.dominios, grupo: 'Clientes' },

  { id: 'descuentos', label: 'Descuentos', Icono: ICONOS.descuentos, grupo: 'Cobros y costos' },
  // Al lado de Descuentos: las dos son formas de cobrarle menos a un negocio.
  // Un código descuenta el primer cobro; una campaña congela el precio varios meses.
  { id: 'campanias', label: 'Precios y campañas', Icono: ICONOS.campanias, grupo: 'Cobros y costos' },
  { id: 'costos', label: 'Costos', Icono: ICONOS.costos, grupo: 'Cobros y costos' },

  // Publicar los videos de marketing de Órbita en TikTok, desde la cuenta de la empresa.
  { id: 'marketing', label: 'Marketing', Icono: ICONOS.marketing, grupo: 'Marketing', barra: 5 },
  // El diagrama de las plantillas de WhatsApp: qué botones tiene cada una y a dónde lleva cada botón.
  { id: 'plantillas', label: 'Plantillas', Icono: ICONOS.plantillas, grupo: 'Marketing' },
  // Escribirle a alguien de afuera con la plantilla de Órbita.
  { id: 'correo', label: 'Correo', Icono: ICONOS.correo, grupo: 'Marketing', barra: 6 },
  // El editor de orbita.site: textos, secciones y la temática de cada fecha
  // (Navidad, Hot Sale…), con vista previa y sin desplegar.
  { id: 'sitio', label: 'Sitio web', Icono: ICONOS.sitio, grupo: 'Marketing' },

  // El plan de trabajo de los módulos nuevos (Turnos, Gimnasio, Alquileres). Solo visual: sus datos viven en la web
  // (modules/superadmin/modulos/) y lo que se marca, en el navegador.
  { id: 'modulos', label: 'Módulos', Icono: ICONOS.modulos, grupo: 'Producto', barra: 4 },
  // El paso previo a que alguien sea un negocio.
  { id: 'wizard', label: 'Wizard', Icono: ICONOS.wizard, grupo: 'Producto' },
  // Con una pastilla cuando Orbi está apagado (la pone el dashboard): un
  // apagón de la IA tiene que verse desde cualquier sección, no solo acá.
  { id: 'orbi', label: 'Orbi', Icono: ICONOS.orbi, grupo: 'Producto' },
  { id: 'auditoria', label: 'Auditoría', Icono: ICONOS.auditoria, grupo: 'Producto' },

  { id: 'admins', label: 'Admins', Icono: ICONOS.admins, grupo: 'Equipo' },
  { id: 'logs', label: 'Actividad', Icono: ICONOS.logs, grupo: 'Equipo' },
  { id: 'testeo', label: 'Testeo de emails', Icono: ICONOS.testeo, grupo: 'Equipo' },
]

// ─── Resumen ──────────────────────────────────────────────────────────────────
// El rubro lo escribe cada negocio: «tienda» y «Tienda» son el mismo, y el que no lo cargó se dice.
function rubrosJuntos(filas: { industry: string; count: number }[]) {
  const juntos = new Map<string, { label: string; value: number }>()
  for (const { industry, count } of filas) {
    const nombre = industry?.trim() || 'Sin rubro'
    const ya = juntos.get(nombre.toLowerCase())
    if (ya) ya.value += count
    else juntos.set(nombre.toLowerCase(), { label: conMayuscula(nombre), value: count })
  }
  return [...juntos.values()].sort((a, b) => b.value - a.value)
}

const TEXTO_DEL_PERIODO: Record<number, string> = { 7: 'los últimos 7 días', 30: 'los últimos 30 días', 90: 'los últimos 3 meses', 180: 'los últimos 6 meses' }

function TabResumen({ sinFacturacion = false, abiertas = 0, puedeVer, onIr }: {
  sinFacturacion?: boolean
  // Consultas de soporte abiertas: es el mismo número de la pastilla del menú.
  abiertas?: number
  puedeVer: (t: Tab) => boolean
  onIr: (t: Tab) => void
}) {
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

  const cobrado = revenue?.series.reduce((t, p) => t + p.amount, 0)
  const altas = growth?.series.map((p) => ({ date: p.date, negocios: p.businesses, suscripciones: p.subscriptions }))
  // Lo que espera a alguien del equipo. Cada renglón lleva a la sección donde se resuelve, y solo si esa persona la ve.
  const vencidos = data.subscriptions.byStatus.PAST_DUE ?? 0
  const porRubro = (
    <Card title="Negocios por rubro">
      <BarDistribution
        items={rubrosJuntos(data.businesses.byIndustry)}
        maxItems={8}
      />
    </Card>
  )
  const porModo = (
    <Card title="Negocios por modo">
      <BarDistribution partes items={reparto(data.businesses.byMode, MODE_LABELS)} />
    </Card>
  )
  const pendientes = ([
    { a: 'soporte', n: abiertas, texto: abiertas === 1 ? 'consulta abierta' : 'consultas abiertas', donde: 'Responder en Soporte' },
    { a: 'negocios', n: sinFacturacion ? 0 : vencidos, texto: vencidos === 1 ? 'pago vencido' : 'pagos vencidos', donde: 'Ver en Negocios' },
    { a: 'dominios', n: data.domains.expiringSoon, texto: data.domains.expiringSoon === 1 ? 'dominio por vencer' : 'dominios por vencer', donde: data.domains.expiringSoon === 1 ? 'Hay que renovarlo pronto' : 'Hay que renovarlos pronto' },
  ] as { a: Tab; n: number; texto: string; donde: string }[]).filter((p) => p.n > 0 && puedeVer(p.a))

  return (
    <div className="sa-pantalla sa-resumen">
      <PageHeader
        title="Resumen"
        action={<div className="sa-solo-escritorio"><RangePicker value={range} onChange={setRange} /></div>}
      />

      <section className="sa-cielo" aria-label={sinFacturacion ? 'Negocios' : 'Facturación'}>
        <Horizonte />
        <div className="sa-cielo-cifra">
          {sinFacturacion ? (
            <>
              <span>Negocios totales</span>
              <strong>{data.businesses.total.toLocaleString('es-AR')}</strong>
              <dl className="sa-cielo-datos">
                <div><dt>Altas últimos 30 días</dt><dd>+{data.businesses.newLast30Days}</dd></div>
                <div><dt>Funcionando hoy</dt><dd>{data.businesses.active}</dd></div>
              </dl>
            </>
          ) : (
            <>
              <span>Facturación mensual</span>
              <strong><Cifra>{money(data.subscriptions.mrr)}</Cifra></strong>
              <p>Suma de las suscripciones pagas activas</p>
              <dl className="sa-cielo-datos">
                <div><dt>Cobrado en {TEXTO_DEL_PERIODO[range]}</dt><dd>{cobrado === undefined ? '…' : <Cifra entran={14}>{money(cobrado)}</Cifra>}</dd></div>
              </dl>
            </>
          )}
        </div>
        <div className="sa-cielo-grafico">
          {/* En el teléfono el período va acá, pegado a lo que cambia; en la compu, arriba, porque alcanza a toda la pantalla. */}
          <div className="sa-solo-app"><RangePicker value={range} onChange={setRange} /></div>
          <p>{sinFacturacion ? `Negocios nuevos ${cadaBarra(altas?.length ?? 0)}` : `Ingresos ${cadaBarra(revenue?.series.length ?? 0)}, solo pagos ya aprobados`}</p>
          {sinFacturacion
            ? (altas ? <BarSeriesChart enCielo alto={160} data={altas} series={[{ key: 'negocios', label: 'Negocios nuevos', uno: 'Negocio nuevo' }]} cargando={cargandoGrowth} /> : <div style={{ height: 160 }} />)
            : (revenue ? <BarSeriesChart enCielo alto={160} data={revenue.series.map((p) => ({ date: p.date, value: p.amount }))} series={[{ key: 'value', label: 'Ingresos' }]} formatValue={fmtMoney} formatTick={fmtMoneyCorto} vacio="No entró ningún pago en este período." cargando={cargandoRevenue} /> : <div style={{ height: 160 }} />)}
        </div>
      </section>

      {puedeVer('soporte') && <section className="sa-junto">
        <h2 className="sa-titulo">Para atender</h2>
        {pendientes.length === 0 ? (
          <div className="sa-aviso">No hay nada esperando: ni consultas abiertas, ni pagos vencidos, ni dominios por vencer.</div>
        ) : (
          <ul className="sa-atender">
            {pendientes.map((p) => (
              <li key={p.a}>
                <button type="button" onClick={() => onIr(p.a)}>
                  <b>{p.n}</b>
                  <span>{p.texto}<small>{p.donde}</small></span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>}

      <div className="sa-lado-y-ancho">
        <Card title="Negocios">
          {/* Sin facturación, el total ya es el número grande de arriba. */}
          {!sinFacturacion && <div className="sa-cifra">
            <strong>{data.businesses.total.toLocaleString('es-AR')}</strong>
            <span>+{data.businesses.newLast30Days} en los últimos 30 días</span>
          </div>}
          <BarraApilada partes={[
            { label: data.businesses.active === 1 ? 'activo' : 'activos', value: data.businesses.active, tono: 'var(--chart-1)' },
            { label: data.businesses.paused === 1 ? 'pausado' : 'pausados', value: data.businesses.paused, tono: 'var(--color-warning)' },
            { label: 'en borrador', value: data.businesses.draft, tono: 'var(--color-border-strong)' },
          ]} />
          <dl className="sa-datos">
            <div><dt>Direcciones de orbita.site en uso</dt><dd>{data.domains.subdomainsInUse}</dd></div>
            {data.businesses.test > 0 && <div><dt>De prueba, aparte (no cuentan)</dt><dd>{data.businesses.test}</dd></div>}
          </dl>
        </Card>
        <Card title={`${sinFacturacion ? 'Suscripciones nuevas' : 'Altas'} ${cadaBarra(altas?.length ?? 0)}`}>
          {!altas ? <ChartSkeleton alto={168} /> : (
            <BarSeriesChart
              alto={168}
              data={altas}
              series={[
                { key: 'negocios', label: 'Negocios nuevos', uno: 'Negocio nuevo' },
                { key: 'suscripciones', label: 'Suscripciones pagas nuevas', uno: 'Suscripción paga nueva' },
              ].slice(sinFacturacion ? 1 : 0)}
              cargando={cargandoGrowth}
            />
          )}
        </Card>
      </div>

      {sinFacturacion ? <Row2>{porRubro}{porModo}</Row2> : (
        <div className="sa-ancho-y-lado">
          {/* El estado de una suscripción SÍ significa bien/mal, así que acá el
              color es de estado. En los otros repartos la categoría es solo
              identidad, y todas las barras van del mismo color: el largo ya
              codifica la magnitud. */}
          <Card title="Suscripciones por estado">
            <BarDistribution partes items={repartoConEstado(data.subscriptions.byStatus, SUB_STATUS_LABELS)} />
          </Card>
          <Card title="Suscripciones por origen">
            <BarDistribution partes items={reparto(data.subscriptions.byOrigin, SUB_ORIGIN_LABELS)} />
          </Card>
        </div>
      )}

      {!sinFacturacion && (
        <div className="sa-ancho-y-lado sa-parejo">
          <Card title="Los que más facturan" subtitle="Suscripción paga activa, de mayor a menor" noPad>
            {!subs ? <Loader /> : topNegocios.length === 0 ? (
              <Empty text="Todavía no hay suscripciones pagas activas." />
            ) : (
              <Table
                head={['Negocio', 'Plan', 'Por mes', 'Vence el']}
                alignRight={[2, 3]}
                rows={topNegocios.map((s) => ({
                  key: s.businessId,
                  movil: { imagen: <Avatar nombre={s.business!.name} size={40} />, titulo: s.business!.name, detalle: `${humanize(s.plan, PLAN_LABELS)} · vence el ${date(s.currentPeriodEnd)}`, derecha: <strong className="sa-monto">{money(s.amount)}</strong> },
                  cells: [
                    <Quien key="n" nombre={s.business!.name} />,
                    humanize(s.plan, PLAN_LABELS),
                    <span key="m" className="sa-monto">{money(s.amount)}</span>,
                    date(s.currentPeriodEnd),
                  ],
                }))}
              />
            )}
          </Card>
          <div className="sa-columna">{porRubro}{porModo}</div>
        </div>
      )}
    </div>
  )
}

// ─── Negocios ─────────────────────────────────────────────────────────────────
function TabNegocios() {
  const router = useRouter()
  const { user } = useAuth()
  const puedeCrear = user?.type === 'platform_admin' && user.admin.role === 'SUPERADMIN'
  const [creando, setCreando] = useState<'turnos' | 'alquileres' | null>(null)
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
    <div className="sa-pantalla cl cl-negocios" data-tipo={tipo}>
      <PageHeader
        title="Negocios"
        accion="final"
        subtitle={tipo === 'reales'
          ? 'Los negocios de clientes. Hacé clic en una fila para ver su detalle.'
          : 'Negocios de prueba del equipo y la demo: siguen funcionando, pero no cuentan en ninguna métrica.'}
        // Los pilotos de Turnos y los negocios de Alquileres se crean desde acá mientras su alta pública esté cerrada. Solo el superadmin (la API lo exige).
        action={puedeCrear && (
          <div className="sa-varios">
            <button type="button" onClick={() => setCreando('turnos')} className="ds-hover" style={btnGhost}><Plus size={16} strokeWidth={2} aria-hidden /> Crear negocio de Turnos</button>
            <button type="button" onClick={() => setCreando('alquileres')} className="ds-hover" style={btnGhost}><Plus size={16} strokeWidth={2} aria-hidden /> Crear negocio de Alquileres</button>
          </div>
        )}
      />
      {creando === 'turnos' && <CrearNegocioTurnos onCerrar={() => { setCreando(null); setVuelta((v) => v + 1) }} />}
      {creando === 'alquileres' && <CrearNegocioAlquileres onCerrar={() => { setCreando(null); setVuelta((v) => v + 1) }} />}

      <div className="sa-filtros">
        <div className="sa-herramientas">
          <Buscador valor={search} onCambiar={setSearch} placeholder="Nombre, dirección web o rubro" etiqueta="Buscar un negocio" />
          <Segmentos
            etiqueta="Tipo de negocios"
            valor={tipo}
            onCambiar={setTipo}
            opciones={[
              { id: 'reales', texto: data?.tipos ? `Reales · ${data.tipos.reales}` : 'Reales' },
              { id: 'pruebas', texto: data?.tipos ? `De prueba · ${data.tipos.pruebas}` : 'De prueba' },
            ]}
          />
        </div>
        {/* Los módulos que están por salir, separados de las tiendas. */}
        <Solapas
          etiqueta="Módulo"
          valor={modulo ?? 'todos'}
          onCambiar={(m) => setModulo(m === 'todos' ? null : m)}
          opciones={[{ id: 'todos' as const, texto: 'Todos' }, ...MODULOS_NEGOCIO.map((m) => ({ id: m, texto: NOMBRE_MODULO[m], cuenta: data?.modulos?.[m] }))]}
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
              // En el teléfono, lo que hace falta para reconocerlo y decidir si se abre: el resto está en la ficha.
              movil: {
                imagen: <Avatar nombre={b.name} estado={b.status} size={42} />,
                titulo: b.name,
                detalle: [
                  NOMBRE_MODULO[b.modulo] ?? 'Tienda',
                  b.status === 'active' ? (b.modulo === 'TIENDA' ? contar(b.counts.orders, 'pedido', 'pedidos') : contar(b.counts.customers, 'cliente', 'clientes')) : b.status === 'paused' ? 'Pausado' : 'En borrador',
                ].join(' · '),
                derecha: !b.subscription
                  ? <span className="sa-apagado">Sin plan</span>
                  : b.subscription.status !== 'ACTIVE'
                    ? <SubBadge status={b.subscription.status} origin="" />
                    : b.subscription.origin === 'COMP' ? <span className="sa-apagado">Cortesía</span> : undefined,
              },
              cells: [
                <Quien key="n" nombre={b.name} estado={b.status} detalle={<>{b.subdomain}.orbita.site{b.customDomain && <><i> · </i><span>{b.customDomain}</span></>}</>} />,
                NOMBRE_MODULO[b.modulo] ?? 'Tienda',
                b.owner
                  ? <div key="o" className="sa-dos"><b>{b.owner.name}</b><small>{b.owner.email}</small></div>
                  : <span key="o" className="sa-apagado">Sin dueño</span>,
                <StatusBadge key="s" status={b.status} />,
                b.subscription ? <SubBadge key="sub" status={b.subscription.status} origin={b.subscription.origin} /> : <span key="sub" className="sa-apagado">Sin suscripción</span>,
                <Num key="p" n={b.counts.products} aplica={CON_PRODUCTOS.includes(b.modulo)} />,
                <Num key="pe" n={b.counts.orders} aplica={CON_PRODUCTOS.includes(b.modulo)} />,
                <Num key="c" n={b.counts.customers} />,
              ],
            }))}
          />
          <div className="sa-total">
            {data.total === 1 ? '1 negocio' : `${data.total} negocios`}{tipo === 'pruebas' ? ' de prueba' : ''}{modulo ? ` de ${NOMBRE_MODULO[modulo]}` : ''}{data.total > data.data.length ? ` · se muestran los primeros ${data.data.length}` : ''}
          </div>
        </Card>
      )}
    </div>
  )
}

const MODULOS_NEGOCIO: ModuloNegocio[] = ['TIENDA', 'TURNOS', 'ALQUILERES', 'GIMNASIO', 'POS']
// Los que venden productos: en los demás, productos y pedidos son siempre cero.
const CON_PRODUCTOS: ModuloNegocio[] = ['TIENDA', 'POS']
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


// Número de tabla: el cero va apagado, así se ve de un vistazo dónde hay movimiento. Donde no corresponde (los pedidos
// de un gimnasio) queda una raya; el 0 sigue escrito para el lector de pantalla.
function Num({ n, aplica = true }: { n: number; aplica?: boolean }) {
  if (n === 0 && !aplica) return <span className="cl-no-va"><span className="sa-oculto">0</span></span>
  return <span className={n === 0 ? 'sa-apagado' : 'sa-numero'}>{n.toLocaleString('es-AR')}</span>
}

// ─── Dominios ─────────────────────────────────────────────────────────────────

/** Una dirección web que, si no entra en un renglón, sigue abajo después del primer punto en vez de cortarse. */
function Direccion({ dominio }: { dominio: string }) {
  const punto = dominio.indexOf('.') + 1
  return <>{dominio.slice(0, punto)}<wbr />{dominio.slice(punto)}</>
}

/** En orbita.site lo que distingue es el nombre: el resto es igual en todas y va apagado. */
function EnOrbita({ dominio }: { dominio: string }) {
  const punto = dominio.indexOf('.')
  return <>{dominio.slice(0, punto)}<wbr /><span className="cl-cola">{dominio.slice(punto)}</span></>
}

function TabDominios() {
  const { data, error } = useFetch(() => platformApi.domains(), [])
  if (error) return <ErrorBox msg="No se pudieron cargar los dominios." />
  if (!data) return <Loader />

  return (
    <div className="sa-pantalla cl cl-dominios">
      <PageHeader title="Dominios" />

      <Card
        title="Dominios propios"
        action={<span className="sa-cuantos">{data.customDomains.length}</span>}
        noPad
      >
        {data.customDomains.length === 0 ? <Empty text="Todavía ningún negocio tiene un dominio propio." /> : (
          <Table
            head={['Dominio', 'Negocio', 'Origen', 'Estado', 'Certificado SSL', 'Vence el']}
            alignRight={[5]}
            rows={data.customDomains.map((d) => ({
              key: d.domain,
              movil: {
                titulo: <Direccion dominio={d.domain} />,
                detalle: [
                  <span key="n" className="cl-suyo">{d.businessName}</span>,
                  `${humanize(d.source, DOMAIN_SOURCE_LABELS)} · ${d.expiresAt ? `vence el ${date(d.expiresAt)}` : 'sin vencimiento'}`,
                  d.sslStatus !== 'ACTIVE' && <Chip key="ssl" text={`SSL: ${humanize(d.sslStatus, SSL_LABELS)}`} tone={toneEstado(d.sslStatus)} dot />,
                ],
                derecha: <Chip text={humanize(d.status, DOMAIN_STATUS_LABELS)} tone={toneEstado(d.status)} dot />,
              },
              cells: [
                <b key="d" className="sa-fuerte"><Direccion dominio={d.domain} /></b>,
                <span key="n" className="cl-suyo">{d.businessName}</span>,
                humanize(d.source, DOMAIN_SOURCE_LABELS),
                <Chip key="st" text={humanize(d.status, DOMAIN_STATUS_LABELS)} tone={toneEstado(d.status)} dot title={`Estado en el sistema: ${d.status}`} />,
                <Chip key="ssl" text={humanize(d.sslStatus, SSL_LABELS)} tone={toneEstado(d.sslStatus)} dot title={`Estado en el sistema: ${d.sslStatus}`} />,
                d.expiresAt ? date(d.expiresAt) : <span key="v" className="sa-apagado">Sin vencimiento</span>,
              ],
            }))}
          />
        )}
      </Card>

      <Card
        title="Direcciones en orbita.site"
        action={<span className="sa-cuantos">{data.subdomains.length}</span>}
        noPad
      >
        <Table
          head={['Dirección', 'Negocio', 'Modo', 'Estado']}
          rows={data.subdomains.map((s) => ({
            key: s.subdomain,
            movil: { titulo: <EnOrbita dominio={s.fullHost} />, detalle: [<span key="n" className="cl-suyo">{s.businessName}</span>, humanize(s.mode, MODE_LABELS)], derecha: <StatusBadge status={s.status} /> },
            cells: [
              <b key="s" className="sa-fuerte"><EnOrbita dominio={s.fullHost} /></b>,
              <span key="n" className="cl-suyo">{s.businessName}</span>,
              // La columna ya dice «Modo».
              humanize(s.mode, MODE_LABELS).replace(/^Modo (.)/, (_, l: string) => l.toUpperCase()),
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

const claveDeDia = (d: Date) => d.toLocaleDateString('en-CA')
/** «Hoy», «Ayer» o la fecha: lo reciente se reconoce sin hacer la cuenta. */
function cuando(iso: string): string {
  const ayer = new Date()
  const hoy = claveDeDia(ayer)
  ayer.setDate(ayer.getDate() - 1)
  const dia = claveDeDia(new Date(iso))
  return dia === hoy ? 'Hoy' : dia === claveDeDia(ayer) ? 'Ayer' : date(iso)
}
/** Lo mismo, adentro de una frase: «Entró hoy», «Entró el 23/12/2026». */
const entro = (iso: string | null) => (iso ? `Entró ${cuando(iso).replace(/^(?=\d)/, 'el ').toLowerCase()}` : 'Nunca entró')

function TabDuenos() {
  const { data, error } = useFetch(() => platformApi.owners(), [])
  if (error) return <ErrorBox msg="No se pudieron cargar los dueños." />
  if (!data) return <Loader />

  return (
    <div className="sa-pantalla cl cl-duenos">
      <PageHeader title="Dueños" />
      <Card noPad>
        <Table
          head={['Dueño', 'Negocio', 'Contacto', 'Último acceso']}
          alignRight={[3]}
          rows={data.map((o) => {
            // El teléfono que cargó en el alta. Abre WhatsApp con el número
            // ya normalizado (549 + área), escriba como lo haya escrito.
            const whatsapp = o.phone ? normalizarWhatsApp(o.phone) : null
            return {
              key: o.id,
              movil: {
                imagen: <Avatar persona nombre={o.name} size={42} />,
                titulo: o.emailVerified ? o.name : <span className="sa-varios">{o.name}<Chip text="Sin verificar" tone="amber" dot /></span>,
                // Primero la persona y su negocio; cómo escribirle, abajo, a todo el ancho y más chico.
                detalle: <span className="cl-suyo">{o.business?.name ?? 'Sin negocio'}</span>,
                pie: <span className="cl-escribirle"><span>{o.email}</span><span>{o.phone || 'Sin celular'}</span><span>{entro(o.lastAccessAt)}</span></span>,
                derecha: whatsapp
                  ? <a className="sa-redondo" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${o.name} por WhatsApp, ${o.phone}`}><MessageCircle size={21} strokeWidth={1.8} aria-hidden="true" /></a>
                  : undefined,
              },
              cells: [
                <Quien persona key="n" nombre={o.name} />,
                o.business
                  ? <div key="b" className="sa-dos cl-suyo"><b>{o.business.name}</b><small>{o.business.subdomain}.orbita.site</small></div>
                  : <span key="b" className="sa-apagado">Sin negocio</span>,
                <div key="t" className="sa-dos" data-entera="">
                  <b>{whatsapp ? <a className="sa-link" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" title="Escribirle por WhatsApp">{o.phone}</a> : <span className="sa-apagado">Sin celular</span>}</b>
                  <small className="cl-juntos"><span>{o.email} </span>{!o.emailVerified && <em className="sa-ojo">Sin verificar</em>}</small>
                </div>,
                o.lastAccessAt ? <span key="la" title={dateTime(o.lastAccessAt)}>{cuando(o.lastAccessAt)}</span> : <span key="la" className="sa-apagado">Nunca entró</span>,
              ],
            }
          })}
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
    <div className="sa-pantalla cl cl-admins">
      <PageHeader
        title="Admins"
        accion="flota"
        action={
          <button onClick={() => setEditando('nuevo')} className="ds-hover" style={btnPrimary}>
            <Plus size={16} strokeWidth={2} /> Nuevo admin
          </button>
        }
      />
      {aviso && <div role="status" className="sa-aviso" data-tono="green">{aviso}</div>}
      <Card noPad>
        <Table
          head={['Nombre y rol', 'Email', 'Último acceso', 'Acciones']}
          alignRight={[3]}
          rows={data.map((a) => {
            const comoEntra = [a.hasPassword && (a.hasTempPassword ? 'Contraseña temporal' : 'Contraseña'), a.hasGoogle && 'Google'].filter(Boolean).join(' y ') || 'Todavía no configuró cómo entrar'
            const marcas = <>{a.id === currentAdminId && <Chip text="Vos" tone="blue" />}{!a.isActive && <Chip text="Inactivo" tone="gray" />}</>
            const rol = (
              <span className="cl-rol">
                {/* La cuenta de demostración va en ámbar, como su aviso: de un vistazo se ve que no es alguien del equipo. */}
                {a.role === 'REVISOR' ? <Pill text={ROLE_LABELS[a.role] ?? a.role} tone="amber" /> : <b>{ROLE_LABELS[a.role] ?? a.role}</b>}
                <span>{a.jobTitle || 'Sin cargo'}</span>
                {a.role !== 'SUPERADMIN' && (a.permisos ?? []).map((p) => (
                  <Chip key={p} text={`+ ${NOMBRE_CORTO_DE_PERMISO[p as PermisoDePlataforma] ?? p}`} tone="violet" title="Permiso habilitado por un superadmin" />
                ))}
              </span>
            )
            const acciones = (
              <>
                <button onClick={() => setEditando(a)} className="ds-hover" style={btnGhostSm}>Editar</button>
                {a.isActive && a.id !== currentAdminId && (
                  <button onClick={() => { setAviso(''); setRestableciendo(a) }} className="ds-hover" style={btnGhostSm}>Restablecer contraseña</button>
                )}
                {!a.isActive && (
                  <button onClick={() => { setAviso(''); setReactivando(a) }} className="ds-hover" style={btnGhostSm}>Reactivar</button>
                )}
                {a.isActive && a.id !== currentAdminId && (
                  <button onClick={() => setDesactivando(a)} className="ds-hover cl-peligro" style={btnGhostSm}>Desactivar</button>
                )}
              </>
            )
            return {
            key: a.id,
            movil: {
              imagen: <Avatar persona nombre={a.name} size={42} />,
              titulo: <span className="sa-varios">{a.name}{marcas}</span>,
              detalle: [
                rol,
                a.email,
                a.personalEmail && `Personal: ${a.personalEmail}`,
                `${entro(a.lastAccessAt)} · ${comoEntra}`,
              ],
              pie: acciones,
              alLado: true,
            },
            cells: [
              <Quien persona key="n" nombre={a.name} detalle={rol} extra={marcas} />,
              <div key="e" className="sa-dos" data-entera=""><b>{a.email}</b>{a.personalEmail && <small>Personal: {a.personalEmail}</small>}</div>,
              <div key="la" className="sa-dos"><b>{a.lastAccessAt ? <span title={dateTime(a.lastAccessAt)}>{cuando(a.lastAccessAt)}</span> : <span className="sa-apagado">Nunca entró</span>}</b><small>{comoEntra}</small></div>,
              <div key="acciones" className="sa-varios sa-al-final" data-quietas="">{acciones}</div>,
            ],
            }
          })}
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
        <div className="cl-sin-peligro">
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
        </div>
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
    <ModalShell onClose={onClose} title={admin ? 'Editar admin' : 'Nuevo admin'} ancho={600}>
      <form onSubmit={handleSubmit} className="sa-formulario">
        {error && <ErrorBox msg={error} />}
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>Quién es</legend>
          <div className="sa-campos">
            <Field label="Nombre y apellido">
              <input value={name} onChange={(e) => setName(e.target.value)} className="ds-field" style={inputStyle} />
            </Field>
            <Field label="Cargo (opcional)">
              <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={40} placeholder="CEO, CTO, CPO, Soporte…" className="ds-field" style={inputStyle} />
            </Field>
          </div>
          {/* Es lo que ve el negocio cuando esta persona responde en Soporte:
              "Ale Pérez · CEO de Órbita". Sin cargo, "Soporte de Órbita". */}
          <p className="sa-nota">Así firma las respuestas de Soporte: {name.trim() || 'Nombre'} · {jobTitle.trim() ? `${jobTitle.trim()} de Órbita` : 'Soporte de Órbita'}</p>
          <div className="sa-campos">
            <Field label="Email">
              {/* El backend no soporta cambiar el email de un admin existente. */}
              <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!admin} className="ds-field" style={{ ...inputStyle, opacity: admin ? 0.6 : 1 }} />
            </Field>
            <Field label="Correo personal (opcional)">
              <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} placeholder="nombre@gmail.com" autoComplete="off" aria-describedby="admin-correo-personal" className="ds-field" style={inputStyle} />
            </Field>
          </div>
          <p id="admin-correo-personal" className="sa-nota">Al correo personal (Gmail, etc.) viaja la contraseña temporal cuando la restablecés, y también el código de acceso al panel, además del correo de la cuenta.</p>
        </fieldset>
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>Qué puede hacer</legend>
          {/* La ayuda aparece al elegirlo: es el único rol que no es de alguien del equipo, y hay que saber qué se está creando. */}
          <Field label="Rol" hint={esRevisor ? 'Es la cuenta que se les da a Apple y a Google para revisar la app. Entra sin el código por mail, ve negocios y consultas de ejemplo y no puede leer ni cambiar nada real.' : undefined}>
            <select value={role} onChange={(e) => setRole(e.target.value as PlatformAdminRole)} className="ds-field" style={inputStyle}>
              <option value="OPERATOR">Operador</option>
              <option value="MARKETING">Marketing (Resumen, Clientes, Wizard, Marketing, Plantillas y Correo)</option>
              <option value="SUPERADMIN">Super administrador</option>
              <option value="REVISOR">Revisor de las tiendas (demostración)</option>
            </select>
          </Field>
          <div role="group" aria-label="Permisos extra" className="cl-permisos">
            <h4>Permisos extra</h4>
            {role === 'SUPERADMIN' ? (
              <p className="sa-nota">Un super administrador ya puede todo: no necesita permisos extra.</p>
            ) : esRevisor ? (
              <p className="sa-nota">La cuenta de demostración no lleva permisos extra: no es de alguien del equipo.</p>
            ) : (
              <>
                {PERMISOS_DE_PLATAFORMA.map((p) => (
                  <label key={p.id} className="sa-tilde">
                    <input type="checkbox" checked={permisos.includes(p.id)} onChange={() => alternarPermiso(p.id)} />
                    <span><b>{p.nombre}</b><small>{p.detalle}</small></span>
                  </label>
                ))}
                <p className="sa-nota">
                  Lo que le habilitás a esta persona además de lo de su rol. Se lo podés sacar cuando quieras: deja de valer al instante.
                </p>
              </>
            )}
          </div>
        </fieldset>
        {/* A las tiendas se les pasa un usuario y una contraseña, y la temporal obliga a elegir otra al entrar: si se
            les diera esa, quien revisa en una tienda dejaría afuera a quien revisa en la otra. */}
        {!admin && (
          <p className="sa-nota">
            {esRevisor
              ? 'Sin contraseña inicial: creásela después con "Restablecer contraseña" y entrá una vez con esa temporal para elegir la definitiva. Esa es la que se les pasa a las tiendas.'
              : 'Sin contraseña inicial: entra vinculando su cuenta de Google en el primer login, o la creás después con "Restablecer contraseña" (le llega por mail).'}
          </p>
        )}
        <div className="sa-acciones" style={{ marginTop: 8 }}>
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
      <form onSubmit={handleSubmit} className="sa-formulario">
        {error && <ErrorBox msg={error} />}
        <p className="sa-parrafo">
          Le generamos una contraseña temporal y se la mandamos por mail junto con su correo de la cuenta (<strong>{admin.email}</strong>). Al entrar, el panel le pide elegir una propia. La temporal vence a las 72 horas y cierra sus sesiones abiertas.
        </p>
        <Field label="Correo personal al que se envía" hint="Se guarda en su cuenta: también recibe ahí el código de acceso al panel.">
          <input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} placeholder="nombre@gmail.com" autoComplete="off" autoFocus className="ds-field" style={inputStyle} />
        </Field>
        <div className="sa-acciones" style={{ marginTop: 8 }}>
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
      <form onSubmit={handleSubmit} className="sa-formulario">
        <p className="sa-parrafo">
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
        <div className="sa-acciones" style={{ marginTop: 8 }}>
          <button type="button" onClick={onSalir} className="ds-hover" style={btnGhost}>Cerrar sesión</button>
          <button type="submit" disabled={guardando || !actual || !nueva || !confirmar} className="ds-hover" style={btnPrimary}>{guardando ? 'Guardando…' : 'Guardar contraseña'}</button>
        </div>
      </form>
    </ModalShell>
  )
}

// ─── Logs de auditoría ─────────────────────────────────────────────────────────
// Lo que pasó, agrupado por día: la fecha se lee una vez y en cada renglón queda la hora.
function porDia(filas: LogRow[]) {
  const dias: { clave: string; filas: LogRow[] }[] = []
  for (const l of filas) {
    const clave = claveDeDia(new Date(l.createdAt))
    if (dias.at(-1)?.clave === clave) dias.at(-1)!.filas.push(l)
    else dias.push({ clave, filas: [l] })
  }
  return dias.map(({ clave, filas }) => {
    const d = new Date(filas[0].createdAt)
    const reciente = /^\d/.test(cuando(filas[0].createdAt)) ? null : cuando(filas[0].createdAt)
    const semana = d.toLocaleDateString('es-AR', { weekday: 'long' })
    const fecha = [d.getDate(), d.toLocaleDateString('es-AR', { month: 'short' }).replace('.', ''), d.getFullYear() !== new Date().getFullYear() && d.getFullYear()].filter(Boolean).join(' ')
    return { clave, filas, titulo: reciente ?? fecha, resto: reciente ? `${semana} ${fecha}` : semana }
  })
}
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
// Alguien que no pudo entrar es lo único de esta lista que puede necesitar que se haga algo.
const PARA_MIRAR = ['login_failed', 'mfa_code_failed', 'mfa_code_blocked']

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
    <div className="sa-pantalla cl cl-registro">
      <PageHeader title="Registro de actividad" />

      <div className="sa-herramientas sa-tres">
        <select aria-label="Filtrar por admin" value={adminId} onChange={(e) => setAdminId(e.target.value)} className="ds-field" style={inputStyle}>
          <option value="">Todos los admins</option>
          {(admins ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select aria-label="Filtrar por acción" value={action} onChange={(e) => setAction(e.target.value)} className="ds-field" style={inputStyle}>
          <option value="">Cualquier acción</option>
          {Object.entries(ACTION_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select aria-label="Filtrar por negocio" value={businessId} onChange={(e) => setBusinessId(e.target.value)} className="ds-field" style={inputStyle}>
          <option value="">Todos los negocios</option>
          {(businesses?.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {error ? (
        <ErrorBox msg="No se pudieron cargar los logs." />
      ) : !data ? (
        <Loader />
      ) : (
        <div>
          {data.data.length === 0 && <Empty text="Sin resultados" />}
          <div className="cl-dias">
            {porDia(data.data).map((dia) => (
              <section key={dia.clave}>
                <h2>{dia.titulo} <small>{dia.resto}</small></h2>
                <ol>
                  {dia.filas.map((l) => (
                    <li key={l.id}>
                      <time dateTime={l.createdAt} title={dateTime(l.createdAt)}>{horaDe(l.createdAt)}</time>
                      <p>
                        <b data-ojo={PARA_MIRAR.includes(l.action) ? '' : undefined}>{ACTION_LABELS[l.action] ?? l.action}</b>
                        {l.businessName && <span>{l.businessName}</span>}
                      </p>
                      <span className="cl-quien">{l.admin.name}</span>
                      <DetalleLog details={l.details} />
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
          <div className="sa-total">
            {data.total === 1 ? '1 movimiento' : `${data.total} movimientos`}{data.total > data.data.length ? ` · se muestran los últimos ${data.data.length}` : ''}
          </div>
        </div>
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
  titulo: 'Título',
  creditos: 'Créditos',
  area: 'Área',
  number: 'Consulta',
  from: 'De',
  to: 'Para',
  subject: 'Asunto',
  code: 'Código',
  percentOff: 'Descuento (%)',
  maxUses: 'Tope de usos',
  months: 'Meses',
  maxSlots: 'Lugares',
  priceBase: 'Precio base',
  priceAdvanced: 'Precio con Avanzado',
  subdomain: 'Dirección',
  ownerEmail: 'Email del dueño',
  cuit: 'CUIT',
  ip: 'IP',
  via: 'Entró con',
  userAgent: 'Navegador',
  codeId: 'Código n.º',
  accion: 'Acción',
  sent: 'Enviado',
  ticket: 'Consulta',
  ajusteId: 'Ajuste n.º',
  businessId: 'Negocio n.º',
  isActive: 'Activo',
  active: 'Activo',
  activo: 'Prendido',
  activa: 'Prendida',
  altaActiva: 'Alta por WhatsApp',
  duenosActivo: 'Atiende a dueños',
  sociosActivo: 'Atiende al equipo',
  porDia: 'Por día',
  includesAdvancedAddon: 'Con Avanzado',
  scheduledDeletionAt: 'Se borra el',
  enviadoA: 'Enviado a',
  despues: 'Después',
  modulo: 'Módulo',
  key: 'Ítem',
  bytes: 'Tamaño',
  mejoraDe: 'Mejora de',
  numero: 'Versión',
  version: 'Versión',
  permisosDados: 'Permisos sumados',
  permisosSacados: 'Permisos sacados',
  responsableId: 'Responsable n.º',
  informeUrl: 'Link del informe',
  checks: 'Puntos tildados o destildados',
  nuevosChecks: 'Puntos nuevos',
  decision: 'Decisión',
}
// En los cambios de precio la clave es el plan: «mensualAvanzado» en Tienda, «turnos.belleza.equipo» en Turnos.
const nombreDelDetalle = (k: string) => DETAIL_LABELS[k] ?? PLAN_LABELS[k] ?? k.split('.').join(', ')
const EN_PESOS = new Set(['amount', 'priceBase', 'priceAdvanced'])

// Valores conocidos que pueden aparecer dentro del detalle de un log.
const VALORES_DETALLE: Record<string, string> = {
  ...ROLE_LABELS,
  ...SUB_STATUS_LABELS,
  ...PLAN_LABELS,
  true: 'Sí',
  false: 'No',
  password: 'Contraseña',
  google: 'Google',
  // Las llamadas del panel pasan por el servidor de la web, que se presenta así.
  node: 'Servidor de la web',
  sin_codigo: 'Sin código',
  admin_inactivo: 'Admin inactivo',
  rehabilitacion_rechazada: 'No se pudo volver a prender',
  PENDIENTE: 'Pendiente',
  EN_CURSO: 'En curso',
  HECHO: 'Hecho',
}
const ES_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}$/i
/** Un valor del registro como se lee: fechas locales, «antes → después», listas con comas y los códigos largos, cortos. */
function comoSeLee(v: unknown, clave?: string): string {
  if (Array.isArray(v)) return v.some((x) => x && typeof x === 'object') ? String(v.length) : v.map((x) => comoSeLee(x)).join(', ')
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    // Los únicos pares que guarda la API son los de precios.
    if ('antes' in o && 'despues' in o) return `${comoSeLee(o.antes, 'amount')} → ${comoSeLee(o.despues, 'amount')}`
    return Object.entries(o).map(([k, x]) => `${nombreDelDetalle(k)}: ${comoSeLee(x, k)}`).join(', ')
  }
  const crudo = String(v ?? '')
  if (crudo === '') return 'nada'
  if (/^\d{4}-\d{2}-\d{2}T/.test(crudo)) return date(crudo)
  if (ES_ID.test(crudo)) return crudo.slice(0, 8)
  if (clave && EN_PESOS.has(clave) && Number.isFinite(Number(crudo))) return money(Number(crudo))
  if (clave === 'bytes' && Number(crudo) > 0) return `${(Number(crudo) / 1024 / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`
  return humanize(crudo, VALORES_DETALLE)
}

function DetalleLog({ details }: { details: unknown }) {
  if (!details || typeof details !== 'object') return null
  const entradas = Object.entries(details as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (entradas.length === 0) return null
  return (
    <span className="sa-detalle-log">
      {entradas.map(([k, v]) => {
        // Los valores también se traducen, no solo la etiqueta: si no, el
        // detalle terminaba diciendo "Rol: SUPERADMIN".
        return (
          <span key={k} title={typeof v === 'string' && ES_ID.test(v) ? v : undefined}><i>{nombreDelDetalle(k)}:</i> {comoSeLee(v, k)}</span>
        )
      })}
    </span>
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

  const grupos: MailTemplateRow['group'][] = ['Cuenta', 'Equipo', 'Pedidos', 'Plataforma', 'Punto de venta']

  const elegir = (id: string) => { setSelected(id); setSendMsg(null) }

  // El mail se ve entero y se recorre con la pantalla, sin una segunda barra adentro.
  const aSuAlto = (marco: HTMLIFrameElement) => {
    marco.style.height = '0px'
    const alto = marco.contentDocument?.documentElement.scrollHeight
    marco.style.height = alto ? `${alto}px` : ''
  }

  return (
    <div className="sa-pantalla cl cl-testeo">
      <PageHeader title="Testeo de emails" />
      <div className="cl-correo">
        {/* En la compu, la lista a la vista; en el teléfono, el selector de siempre. */}
        <select aria-label="Email" className="ds-field sa-indice-chico" style={inputStyle} value={selected ?? ''} onChange={(e) => elegir(e.target.value)}>
          {grupos.map((g) => (
            <optgroup key={g} label={g}>
              {templates.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </optgroup>
          ))}
        </select>
        <nav className="cl-bandeja" aria-label="Emails">
          {grupos.map((g) => {
            const items = templates.filter((t) => t.group === g)
            if (items.length === 0) return null
            return (
              <div key={g}>
                <h2>{g}</h2>
                {items.map((t) => (
                  <button key={t.id} type="button" onClick={() => elegir(t.id)} aria-pressed={selected === t.id} title={`${t.label}: ${t.subject}`}><b>{t.label}</b><small>{t.subject}</small></button>
                ))}
              </div>
            )
          })}
        </nav>

        <article className="cl-mensaje">
          <h2>{preview?.subject ?? 'Cargando…'}</h2>
          <div className="cl-para" role="group" aria-label="Enviar una prueba">
            <span aria-hidden="true">Para</span>
            <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="tu@email.com" aria-label="Email para la prueba" />
            <button onClick={enviarPrueba} disabled={sending || !selected} className="ds-hover" style={btnPrimary}>
              {sending ? 'Enviando…' : 'Enviar prueba'}
            </button>
          </div>
          {sendMsg && <p role="status" className="cl-enviado" data-mal={sendMsg.ok ? undefined : ''}>{sendMsg.text}</p>}
          <p className="sa-nota">Llega un email real, con datos de ejemplo. Se manda igual que uno de verdad, con reintentos, y queda registrado en Actividad.</p>
          {!preview ? <Loader /> : (
            <iframe title="Preview del email" srcDoc={preview.html} onLoad={(e) => aSuAlto(e.currentTarget)} />
          )}
        </article>
      </div>
    </div>
  )
}
