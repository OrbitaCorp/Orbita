import { Fragment, useEffect, useRef, useState } from 'react'
import { ChevronRight, Search, X } from 'lucide-react'
import { PlatformApiError, type BusinessStatus } from '@/lib/platform/api'

// Piezas de UI compartidas entre el dashboard de super admin
// (SuperAdminDashboard) y la página de detalle de negocio (BusinessDetailPage)
// — extraídas de lo que antes vivía todo en pages/superadmin/index.tsx.

// REVISOR es la cuenta de demostración que se les da a Apple y a Google para revisar la app: ve negocios de ejemplo
// (lib/platform/demo). Se muestra como lo que es para quien la usa, no con el nombre del rol.
export const ROLE_LABELS: Record<string, string> = { SUPERADMIN: 'Super administrador', OPERATOR: 'Operador', MARKETING: 'Marketing', REVISOR: 'Demostración' }
// Mismos strings que escribe PlatformService en platformAdminLog.create (ver platform.service.ts).
export const ACTION_LABELS: Record<string, string> = {
  suspend_business: 'Suspender negocio',
  reactivate_business: 'Reactivar negocio',
  hide_business_from_search: 'Ocultar de Google y del directorio',
  show_business_in_search: 'Volver a mostrar en Google y el directorio',
  mark_business_test: 'Marcar como negocio de prueba',
  unmark_business_test: 'Quitar la marca de negocio de prueba',
  habilitar_arca: 'Habilitar facturación ARCA',
  deshabilitar_arca: 'Deshabilitar facturación ARCA',
  tiktok_connect: 'Conectar la cuenta de TikTok de Órbita',
  tiktok_publish: 'Publicar un video en TikTok',
  tiktok_draft: 'Enviar un video a los borradores de TikTok',
  tiktok_disconnect: 'Desconectar la cuenta de TikTok de Órbita',
  instagram_connect: 'Conectar la cuenta de Instagram de Órbita',
  instagram_publish: 'Publicar en Instagram',
  instagram_schedule: 'Programar una publicación de Instagram',
  instagram_discard: 'Descartar una publicación de Instagram',
  instagram_comment_reply: 'Responder un comentario de Instagram',
  instagram_comment_hide: 'Ocultar un comentario de Instagram',
  instagram_comment_show: 'Volver a mostrar un comentario de Instagram',
  instagram_disconnect: 'Desconectar la cuenta de Instagram de Órbita',
  grant_comp: 'Ceder cortesía',
  update_comp: 'Modificar cortesía',
  // Sitio web (apps/api/src/platform/platform-admin-log.service.ts → sitio).
  sitio_publicado: 'Publicar cambios en el sitio web',
  sitio_borrador_guardado: 'Guardar un borrador del sitio web',
  sitio_borrador_descartado: 'Descartar el borrador del sitio web',
  sitio_plantilla_creada: 'Crear una plantilla del sitio web',
  sitio_plantilla_editada: 'Editar una plantilla del sitio web',
  sitio_plantilla_borrada: 'Borrar una plantilla del sitio web',
  sitio_programacion_creada: 'Programar una temática en el sitio web',
  sitio_programacion_editada: 'Editar una programación del sitio web',
  sitio_programacion_borrada: 'Borrar una programación del sitio web',
  create_price_campaign: 'Crear campaña de precio',
  update_price_campaign: 'Editar campaña de precio',
  update_plan_prices: 'Cambiar precios de lista',
  update_turnos_plan_prices: 'Cambiar precios de Turnos',
  create_discount_code: 'Crear código de descuento',
  update_discount_code: 'Editar código de descuento',
  send_discount_code: 'Enviar código de descuento',
  cancel_business: 'Cancelar la suscripción de un negocio',
  create_turnos_business: 'Crear negocio de Turnos',
  create_alquileres_business: 'Crear negocio de Alquileres',
  alta_modulo: 'Abrir o cerrar el alta de un módulo',
  create_admin: 'Crear admin',
  update_admin: 'Editar admin',
  deactivate_admin: 'Desactivar admin',
  reactivate_admin: 'Reactivar admin',
  reset_admin_password: 'Restablecer la contraseña de un admin',
  change_own_password: 'Cambiar su propia contraseña',
  audit_item_update: 'Actualizar ítem de auditoría',
  audit_item_create: 'Crear ítem de auditoría',
  audit_item_delete: 'Borrar ítem de auditoría',
  // Login del super panel, segundo factor por mail y mails de prueba: los
  // escribe PlatformAdminLogService (apps/api/src/platform/platform-admin-log.service.ts,
  // ACCION_LOG_ADMIN) — hallazgo `auditoria-acciones-sin-registro`, parte 3.
  login_ok: 'Ingreso al panel',
  login_failed: 'Ingreso rechazado',
  mfa_code_sent: 'Código de acceso enviado',
  mfa_code_verified: 'Código de acceso verificado',
  mfa_code_failed: 'Código de acceso rechazado',
  mfa_code_blocked: 'Código de acceso bloqueado',
  send_mail_test: 'Enviar mail de prueba',
  send_direct_mail: 'Enviar correo',
  enviar_seguimiento: 'Enviar un seguimiento por WhatsApp',
  password_reset: 'Restablecer contraseña',
  // Orbi: ajuste de cupo mensual y lectura de una conversación (platform-admin-log.service.ts).
  orbi_cupo_ajuste: 'Ajustar cupo de Orbi',
  orbi_maintenance: 'Cambiar el mantenimiento de Orbi',
  instagram_bot_ventas: 'Cambiar a Orbi en Instagram',
  whatsapp_bot_empresa: 'Cambiar a Orbi en WhatsApp',
  captacion_guardar: 'Cambiar la captación por WhatsApp',
  video_registrar: 'Subir un video a la cola',
  video_aprobar: 'Aprobar un video',
  video_comentar: 'Comentar un video',
  video_aviso: 'Avisar que hay videos por revisar',
  tutorial_crear: 'Crear un tutorial',
  tutorial_actualizar: 'Actualizar un tutorial',
  orbi_conversacion_abierta: 'Abrir conversación de Orbi',
  // Soporte: los escribe el módulo support (support-admin.controller.ts).
  support_reply: 'Responder consulta de soporte',
  support_status: 'Cambiar estado de consulta',
}

// Estados y categorías de una consulta de soporte. Claves = enums
// SupportRequestStatus y SupportCategory de Prisma. Las categorías se leen
// igual que en el formulario que ve el negocio (Configuración → Soporte): si
// acá dijera otra cosa, el admin y el cliente hablarían de dos rubros distintos.
export const SUPPORT_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Abierta',
  ANSWERED: 'Respondida',
  CLOSED: 'Cerrada',
}
export const SUPPORT_CATEGORY_LABELS: Record<string, string> = {
  DOMINIO: 'Dominios',
  FACTURACION: 'Facturación / pagos',
  TECNICO: 'Problema técnico',
  CUENTA: 'Cuenta / plan',
  OTRO: 'Otra consulta',
}

// ─── Diccionarios de jerga ────────────────────────────────────────────────────
// El backend devuelve enums en inglés y en mayúsculas (ACTIVE, PAST_DUE,
// SHOWCASE…). Mostrarlos crudos era lo que hacía que el panel se leyera como
// una consola de base de datos: acá se traducen una sola vez y todas las
// pantallas los usan.
// Las claves son los valores EXACTOS de los enums de Prisma
// (apps/api/prisma/schema.prisma) — si no coinciden, humanize() cae al valor
// crudo y el panel vuelve a hablar en mayúsculas.
export const SUB_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Al día',
  PAST_DUE: 'Pago vencido',
  SUSPENDED: 'Suspendida',
  CANCELLED: 'Cancelada',
}
export const SUB_ORIGIN_LABELS: Record<string, string> = { PAID: 'Paga', COMP: 'Cortesía' }
// Los dos planes que escribe hoy el backend: 'starter' en un alta paga
// (subscriptions.service.ts) y 'standard' al ceder una cortesía
// (platform.service.ts).
export const PLAN_LABELS: Record<string, string> = {
  starter: 'Inicial', standard: 'Estándar',
  mensual: 'Mensual', mensualAvanzado: 'Mensual con Avanzado',
  semestral: 'Semestral', semestralAvanzado: 'Semestral con Avanzado',
  anual: 'Anual', anualAvanzado: 'Anual con Avanzado',
}
// Los dos modos que ofrece Órbita: vidriera (catálogo sin carrito) y checkout
// (la tienda vende y cobra online).
export const MODE_LABELS: Record<string, string> = { FULL: 'Modo checkout', SHOWCASE: 'Modo vidriera' }
export const DOMAIN_SOURCE_LABELS: Record<string, string> = { PURCHASED: 'Vendido', LINKED: 'Vinculado' }
export const DOMAIN_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente', VERIFYING: 'Verificando', ACTIVE: 'Activo', SUSPENDED: 'Suspendido', EXPIRED: 'Vencido',
}
export const SSL_LABELS: Record<string, string> = {
  PROVISIONING: 'Emitiéndose', ACTIVE: 'Activo', FAILED: 'Falló',
}
export const PRODUCT_STATUS_LABELS: Record<string, string> = {
  PUBLISHED: 'Publicado', DRAFT: 'Borrador', OUT_OF_STOCK: 'Sin stock',
}
export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  APPROVED: 'Aprobado', FAILED: 'Falló el cobro', PENDING: 'Pendiente',
}
// Ojo: acá el backend NO manda un enum sino el nombre del rol tal como lo creó
// el seed (platform.service.ts devuelve `m.role.name`), que va en minúscula.
export const MEMBER_ROLE_LABELS: Record<string, string> = {
  owner: 'Dueño', admin: 'Administrador', empleado: 'Empleado',
}
// Traduce si conoce la clave; si no, deja el valor crudo (nunca esconde datos).
export function humanize(value: string, dict: Record<string, string>): string {
  return dict[value] ?? value
}
/** Lo que escribió cada uno, con mayúscula al empezar. */
export const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
/** «1 pedido», «37 pedidos»: el número y su palabra no se separan al cortar el renglón. */
export const contar = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-AR')}\u00a0${n === 1 ? uno : varios}`

// ─── Hook de fetch mínimo (sin dependencias externas) ────────────────────────
// Al recargar (ej. cambiar el rango de un gráfico) NO se borran los datos
// viejos: se marca `loading` y quien lo consume atenúa lo que ya está dibujado.
// Antes se ponía data en null y la sección entera se reemplazaba por un
// spinner, así que la página saltaba de alto en cada cambio de filtro.
//
// El efecto NO puede depender de `fn` (se recrea en cada render) ni de `deps`
// (es un array nuevo en cada render). Antes esto se resolvía con
// `useCallback(fn, deps)`, y con el React Compiler activado
// (`reactCompiler: true` en next.config.ts) eso quedó ROTO en silencio: el
// compilador no puede leer una lista de dependencias que llega como variable
// opaca, así que memoiza `fn` por lo que la closure captura de verdad. Un
// `() => api.loQueSea()` no captura nada, con lo cual la callback quedaba
// congelada para siempre y subir un `reloadKey` no volvía a pedir los datos:
// creabas un registro y la lista seguía mostrando lo viejo hasta recargar.
//
// La clave serializada arregla eso sin depender de cómo memoice el compilador:
// es un string, y un string se compara por VALOR en el array de dependencias.
// `fn` viaja por ref para que el efecto siempre llame a la versión última.
// Las deps de este panel son todas primitivas (ids, rangos, contadores); si
// alguna vez hay que pasar un objeto, serializarlo acá seguiría siendo válido
// mientras su forma sea estable.
// `status` es el código HTTP del último error (0 si fue de red o no vino de
// la API de plataforma; null mientras no hubo error). Lo usa Soporte para
// distinguir "la API todavía no tiene este módulo" (404) de una caída real.
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: boolean; status: number | null; loading: boolean } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState(false)
  const [status, setStatus] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const fnRef = useRef(fn)
  useEffect(() => { fnRef.current = fn })

  const key = JSON.stringify(deps)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    setStatus(null)
    fnRef.current()
      .then((d) => { if (!cancelled) { setData(d); setLoading(false) } })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(true)
        setStatus(e instanceof PlatformApiError ? e.status : 0)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [key])
  return { data, error, status, loading }
}

// ─── Layout / contenedores ────────────────────────────────────────────────────
// Cómo se ve cada pieza está en ./estilo.ts (las clases sa-*): acá va solo la
// estructura. Lo que cambia en el celular también se resuelve allá.
export function Grid({ children }: { children: React.ReactNode; small?: boolean }) {
  return <div className="sa-grid">{children}</div>
}
export function Row2({ children }: { children: React.ReactNode }) {
  return <div className="sa-dos-col">{children}</div>
}

// Encabezado de pantalla: el nombre de la sección y su acción principal. En el
// celular el nombre ya está en la barra de arriba (Shell) y acá queda solo para
// el lector de pantalla.
// `accion` dice dónde va esa acción en el celular: 'flota' (la principal, sobre
// la barra de abajo), 'final' (la que casi no se usa, al pie de la pantalla) o,
// sin decir nada, en su lugar.
export function PageHeader({ title, subtitle, action, accion }: { title: string; subtitle?: string; action?: React.ReactNode; accion?: 'flota' | 'final' | 'barra' }) {
  return (
    <div className="sa-encabezado" data-accion={action ? accion : undefined}>
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** «$ 162.400»: el signo acompaña y el número manda. */
export function Cifra({ children, entran = 9 }: { children: string; entran?: number }) {
  const m = /^(-?\$)\s?(.+)$/.exec(children)
  if (!m) return <>{children}</>
  const cifra = <><i className="sa-signo">{m[1]}</i>{m[2]}</>
  // Un número con más caracteres de los que entran en su renglón se achica en proporción.
  return m[2].length > entran ? <data value={m[2]} className="sa-achica" style={{ '--achica': entran / m[2].length } as React.CSSProperties}>{cifra}</data> : cifra
}

export function Kpi({ label, value, accent, hint }: { label: string; value: string; accent?: boolean; hint?: string }) {
  return (
    <div className={accent ? 'sa-kpi sa-kpi-acento' : 'sa-kpi'}>
      <div className="sa-kpi-rotulo">{label}</div>
      <div className="sa-kpi-valor">{value}</div>
      {hint && <div className="sa-kpi-nota">{hint}</div>}
    </div>
  )
}

// Una sección de la pantalla. Sin título y al ras (`noPad`) es la lista principal: va abierta, sin caja.
export function Card({ title, subtitle, children, noPad, action }: { title?: string; subtitle?: string; children: React.ReactNode; noPad?: boolean; action?: React.ReactNode }) {
  return (
    <section className={!title && noPad ? 'sa-bloque sa-abierto-bloque' : 'sa-bloque'}>
      {title && (
        <div className="sa-bloque-cab">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={noPad ? 'sa-bloque-cuerpo sa-al-ras' : 'sa-bloque-cuerpo'}>{children}</div>
    </section>
  )
}

export function DistList({ map, labels }: { map: Record<string, number>; labels?: Record<string, string> }) {
  const entries = Object.entries(map)
  if (entries.length === 0) return <Empty text="Sin datos." />
  // Barra proporcional: de un vistazo se ve el reparto sin tener que comparar
  // números uno por uno.
  const max = Math.max(...entries.map(([, v]) => v), 1)
  return (
    <div className="sa-reparto">
      {entries.map(([k, v]) => (
        <div key={k}>
          <span>{labels?.[k] ?? k}</span>
          <u><i style={{ width: `${Math.round((v / max) * 100)}%`, background: 'var(--chart-1)' }} /></u>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}
export function DistRow({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0' }}>
      <span style={{ color: 'var(--color-body)' }}>{label}</span>
      <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{value}</span>
    </div>
  )
}

/** Cómo se ve una fila en el teléfono: un renglón de lista, con lo que hace falta para reconocerla y decidir si se abre. */
export type FilaMovil = { imagen?: React.ReactNode; titulo: React.ReactNode; detalle?: React.ReactNode | React.ReactNode[]; derecha?: React.ReactNode; hora?: React.ReactNode; pie?: React.ReactNode; alLado?: boolean }

export function Table({ head, rows, alignRight, vacio = 'Sin resultados' }: {
  head: string[]
  rows: { key: string; cells: React.ReactNode[]; onClick?: () => void; movil?: FilaMovil }[]
  // Índices de columna alineados a la derecha. Sin esto cae en la heurística
  // vieja (las últimas 3 columnas si hay más de 4), que acertaba en las tablas
  // de conteos pero desalineaba las demás.
  alignRight?: number[]
  /** Lo que se lee cuando no hay filas. */
  vacio?: string
}) {
  const esDerecha = (i: number, total: number) =>
    alignRight ? alignRight.includes(i) : i >= total - 3 && total > 4
  // En el teléfono una tabla no entra. Si las filas traen `movil`, se dibuja una
  // lista de verdad (un renglón por fila); si no, cada fila se acomoda en dos
  // columnas con el nombre de cada dato arriba (las reglas están en estilo.ts).
  const conLista = rows.length > 0 && rows.every((r) => r.movil)
  // Lo mismo en una ventana angosta (una tablet, media pantalla): si las columnas no entran, se ve la lista.
  const marco = useRef<HTMLDivElement>(null)
  const [noEntra, setNoEntra] = useState(false)
  useEffect(() => {
    const el = marco.current
    if (!conLista || !el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setNoEntra(el.scrollWidth > el.clientWidth + 1))
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [conLista])
  return (
    <>
      <div ref={marco} className="sa-tabla-marco" data-con-lista={conLista ? '' : undefined} data-no-entra={conLista && noEntra ? '' : undefined}>
        <table className="sa-tabla">
          <thead>
            <tr>{head.map((h, i) => <th key={i} className={esDerecha(i, head.length) ? 'sa-der' : undefined}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={head.length} data-ancha="" className="sa-vacia">{vacio}</td></tr>
            ) : rows.map((r) => (
              <tr
                key={r.key}
                onClick={r.onClick}
                data-toca={r.onClick ? '' : undefined}
                tabIndex={r.onClick ? 0 : undefined}
                onKeyDown={r.onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) r.onClick?.() } : undefined}
              >
                {r.cells.map((c, i) => (
                  <td key={i} data-col={head[i] ?? ''} data-principal={i === 0 ? '' : undefined} data-ancha={head[i] === 'Acciones' ? '' : undefined} className={esDerecha(i, r.cells.length) ? 'sa-der' : undefined}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {conLista && (
        <ul className="sa-lista">
          {rows.map((r) => {
            const m = r.movil!
            const adentro = (
              <>
                {m.imagen}
                <span className="sa-fila-texto">
                  {m.hora
                    ? <span className="sa-fila-cab"><span className="sa-fila-titulo">{m.titulo}</span><span className="sa-hora">{m.hora}</span></span>
                    : <span className="sa-fila-titulo">{m.titulo}</span>}
                  {(Array.isArray(m.detalle) ? m.detalle : [m.detalle]).map((d, i) => d && <span key={i} className="sa-fila-detalle">{d}</span>)}
                </span>
                {m.derecha && <span className="sa-fila-derecha">{m.derecha}</span>}
                {r.onClick && !m.hora && <ChevronRight className="sa-flecha" size={18} strokeWidth={2} aria-hidden="true" />}
              </>
            )
            return (
              <li key={r.key}>
                {r.onClick
                  ? <button type="button" className="sa-fila" data-imagen={m.imagen ? '' : undefined} onClick={r.onClick}>{adentro}</button>
                  : <div className="sa-fila" data-imagen={m.imagen ? '' : undefined}>{adentro}</div>}
                {m.pie && <div className="sa-fila-pie" data-botones={m.alLado ? '' : undefined}>{m.pie}</div>}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

// ─── Personas y negocios ──────────────────────────────────────────────────────
const CHICAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'the', 'don', 'doña'])
/** Las dos iniciales que se leen: «La Tranquera Bazar» es TB, no LT. */
export function iniciales(nombre: string): string {
  const palabras = nombre.split(/\s+/).map((p) => p.replace(/^[^\p{L}\p{N}]+/u, '')).filter(Boolean)
  const fuertes = palabras.filter((p) => !CHICAS.has(p.toLowerCase()))
  const usar = fuertes.length > 0 ? fuertes : palabras
  const letras = usar.slice(0, 2).map((p) => [...p][0] ?? '')
  return (letras.join('') || '?').toUpperCase()
}
// Un negocio es una ficha cuadrada y una persona, un círculo: se distinguen por la forma y no por el color, que
// queda para lo que hay que mirar (la marca de la esquina: ámbar en pausa, hueca en borrador).
export function Avatar({ nombre, estado, persona = false, size = 36, style }: { nombre: string; estado?: BusinessStatus; persona?: boolean; size?: number; style?: React.CSSProperties }) {
  return (
    <span aria-hidden="true" className="sa-avatar" data-persona={persona ? '' : undefined} data-estado={estado && estado !== 'active' ? estado : undefined} style={{ width: size, height: size, fontSize: Math.round(size * 0.38), ...style }}>
      {iniciales(nombre)}
    </span>
  )
}
/** Una foto que viene de TikTok o Instagram: su dirección vence. Si ya no carga quedan las iniciales, no un ícono roto. */
export function Foto({ url, nombre, size = 36 }: { url: string | null | undefined; nombre: string; size?: number }) {
  const [rota, setRota] = useState<string | null>(null)
  if (!url || rota === url) return <Avatar nombre={nombre} persona size={size} />
  return <img src={url} alt="" width={size} height={size} className="mk-foto" onError={() => setRota(url)} />
}
/** Un negocio o una persona en una tabla: iniciales, nombre y un renglón de contexto. */
export function Quien({ nombre, detalle, estado, extra, persona }: { nombre: string; detalle?: React.ReactNode; estado?: BusinessStatus; extra?: React.ReactNode; persona?: boolean }) {
  return (
    <div className="sa-quien">
      <Avatar nombre={nombre} estado={estado} persona={persona} />
      <div>
        <b>{nombre}{extra}</b>
        {detalle && <small>{detalle}</small>}
      </div>
    </div>
  )
}

/** Un renglón adentro de una sección: un dato, su contexto y, a la derecha, cómo está. */
export function Renglon({ imagen, titulo, detalle, derecha }: { imagen?: React.ReactNode; titulo: React.ReactNode; detalle?: React.ReactNode; derecha?: React.ReactNode }) {
  return (
    <div className="sa-renglon">
      {imagen}
      <div><b>{titulo}</b>{detalle && <small>{detalle}</small>}</div>
      {derecha}
    </div>
  )
}

// ─── Estados y etiquetas ──────────────────────────────────────────────────────
// Lo normal va en texto común: en una tabla de veinte filas, veinte puntos verdes
// no dicen nada y tapan el único que importa. Un ESTADO (`dot`) lleva punto y
// color solo cuando hay algo que mirar. Una ETIQUETA (sin punto) es una
// categoría y va con un fondo suave.
const SIN_NOVEDAD: Tone[] = ['green', 'gray']
type Tone = 'blue' | 'gray' | 'green' | 'amber' | 'red' | 'violet'

function Chip({ text, tone, dot = false, title }: { text: string; tone: Tone; dot?: boolean; title?: string }) {
  return dot
    ? <span title={title} className="sa-estado" data-tono={tone}>{!SIN_NOVEDAD.includes(tone) && <i aria-hidden="true" />}{text}</span>
    : <span title={title} className="sa-etiqueta" data-tono={tone}>{text}</span>
}
export { Chip }

const STATUS_TONE: Record<BusinessStatus, { tone: Tone; label: string }> = {
  active: { tone: 'green', label: 'Activo' },
  paused: { tone: 'amber', label: 'Pausado' },
  draft:  { tone: 'gray',  label: 'Borrador' },
}
export function StatusBadge({ status }: { status: BusinessStatus }) {
  const s = STATUS_TONE[status]
  return <Chip text={s.label} tone={s.tone} dot />
}

export function SubBadge({ status, origin }: { status: string; origin: string }) {
  const tone: Tone = status === 'ACTIVE' ? 'green' : status === 'PAST_DUE' ? 'amber' : 'red'
  const label = humanize(status, SUB_STATUS_LABELS)
  // La cortesía se marca aparte: no es un estado de cobro sino un origen, y
  // mezclarlos en el mismo texto escondía uno de los dos.
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <Chip text={label} tone={tone} dot title={`Estado en el sistema: ${status}`} />
      {origin === 'COMP' && <Chip text="Cortesía" tone="violet" />}
    </span>
  )
}

export function Pill({ text, tone }: { text: string; tone: Tone }) {
  return <Chip text={text} tone={tone} />
}

// ─── Filtros ──────────────────────────────────────────────────────────────────
/** Pocas opciones que cambian la lista entera. En la compu son solapas; en el teléfono, una tira que se desliza. */
export function Solapas<T extends string>({ opciones, valor, onCambiar, etiqueta }: {
  /** punto: cómo está lo de adentro, con su palabra para quien no ve el color. aviso: la cuenta es de cosas por atender. aparte: acá empieza otro grupo. */
  opciones: { id: T; texto: string; cuenta?: number; aviso?: string; punto?: { tono: Tone; texto: string }; aparte?: boolean }[]
  valor: T
  onCambiar: (id: T) => void
  etiqueta: string
}) {
  return (
    <div role="tablist" aria-label={etiqueta} className="sa-solapas">
      {opciones.map((o) => (
        <Fragment key={o.id}>
          {o.aparte && <i aria-hidden="true" />}
          <button type="button" role="tab" aria-selected={valor === o.id} onClick={() => onCambiar(o.id)}>
            {o.texto}
            {o.punto && <><span aria-hidden="true" className="sa-punto" data-tono={o.punto.tono} /><span className="sa-oculto">, {o.punto.texto}</span></>}
            {o.cuenta !== undefined && <em data-aviso={o.aviso ? '' : undefined}>{o.cuenta.toLocaleString('es-AR')}{o.aviso && <span className="sa-oculto"> {o.aviso}</span>}</em>}
          </button>
        </Fragment>
      ))}
    </div>
  )
}
/** Cuánto va de cuánto (un avance, un consumo): el nombre, los números y una barra fina. */
export function Medidor({ nombre, texto, pct, tono }: { nombre: React.ReactNode; texto: React.ReactNode; pct: number; tono?: Tone }) {
  return (
    <div className="sa-medidor" data-tono={tono}>
      <b>{nombre}</b><span>{texto}</span>
      <div aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
    </div>
  )
}
/** Dos a cuatro opciones que se excluyen (un período, reales o de prueba). */
export function Segmentos<T extends string | number>({ opciones, valor, onCambiar, etiqueta }: {
  opciones: { id: T; texto: string }[]
  valor: T
  onCambiar: (id: T) => void
  etiqueta: string
}) {
  return (
    <div role="group" aria-label={etiqueta} className="sa-segmentos">
      {opciones.map((o) => <button key={String(o.id)} type="button" aria-pressed={valor === o.id} onClick={() => onCambiar(o.id)}>{o.texto}</button>)}
    </div>
  )
}
export function Buscador({ valor, onCambiar, placeholder, etiqueta }: { valor: string; onCambiar: (v: string) => void; placeholder: string; etiqueta?: string }) {
  return (
    <div className="sa-buscador">
      <Search size={16} strokeWidth={1.9} aria-hidden="true" />
      <input value={valor} onChange={(e) => onCambiar(e.target.value)} placeholder={placeholder} aria-label={etiqueta ?? placeholder} className="ds-field" style={inputStyle} />
    </div>
  )
}

// ─── Estados de carga/error ───────────────────────────────────────────────────
export function Loader() {
  return (
    <div className="sa-carga" role="status" aria-label="Cargando">
      {[62, 88, 74, 91, 56].map((w, i) => <i key={i} style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }} />)}
    </div>
  )
}
// `action` (opcional) va a la derecha del texto: casi siempre un "Reintentar".
// Un error sin salida obliga a recargar la página entera y perder los filtros.
export function ErrorBox({ msg, action }: { msg: string; action?: React.ReactNode }) {
  return (
    <div role="alert" className="sa-aviso" data-tono="red">
      <span>{msg}</span>
      {action}
    </div>
  )
}
export function Empty({ text }: { text: string }) {
  return <div className="sa-vacia">{text}</div>
}

// ─── Botones / inputs ─────────────────────────────────────────────────────────
// Los altos salen de variables que en el celular valen más (./estilo.ts): el
// tamaño del mouse en la compu y el del dedo en el teléfono. Van como variables
// porque estos estilos se usan sueltos en cada pantalla, sin clase.
// fontFamily: 'inherit' es obligatorio — <button> e <input> NO heredan la
// tipografía de la página, así que sin esto el panel mezclaba la fuente de
// Órbita con la fuente por defecto del navegador en cada control.
const boton: React.CSSProperties = { cursor: 'pointer', fontFamily: 'inherit', fontWeight: 550, lineHeight: 1, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }
export const btnGhost: React.CSSProperties = { ...boton, height: 'var(--sa-boton, 36px)', padding: '0 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, gap: 7 }
export const btnGhostSm: React.CSSProperties = { ...boton, height: 'var(--sa-boton-chico, 30px)', padding: '0 11px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13, gap: 6 }
// color-on-primary y no '#fff': en oscuro el primario es un celeste claro, y
// el blanco encima queda sin contraste.
export const btnPrimary: React.CSSProperties = { ...boton, height: 'var(--sa-boton, 36px)', padding: '0 16px', borderRadius: 9, border: 'none', background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14, gap: 7 }
export const inputStyle: React.CSSProperties = { height: 'var(--sa-campo, 38px)', padding: '0 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, fontFamily: 'inherit', outline: 'none' }

// ─── Modales ───────────────────────────────────────────────────────────────────
/**
 * `cerrarAlClickAfuera` (true por defecto): con false, un clic en el fondo no
 * cierra; sí la cruz y los botones propios. Para modales que perderían algo al
 * cerrarse sin querer (un formulario a medio llenar, una lectura registrada).
 */
export function ModalShell({ title, children, onClose, cerrarAlClickAfuera = true, ancho = 460, portada }: { title: string; children: React.ReactNode; onClose: () => void; cerrarAlClickAfuera?: boolean; ancho?: number; portada?: React.ReactNode }) {
  // Escape cierra, también con `cerrarAlClickAfuera` en falso: es un gesto a propósito, como la cruz.
  // Con `role="dialog"` es además lo que usa el botón atrás de Android dentro de la app de celular
  // (apps/mobile): sin esto, atrás sacaba de la pantalla con el cuadro abierto.
  const cerrar = useRef(onClose)
  useEffect(() => { cerrar.current = onClose })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current() }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [])
  return (
    <div className="sa-velo" onClick={cerrarAlClickAfuera ? onClose : undefined}>
      <div role="dialog" aria-modal="true" aria-label={title} className="sa-cuadro" onClick={(e) => e.stopPropagation()} style={{ width: `min(${ancho}px, 100%)` }}>
        <div className={portada ? 'sa-cuadro-cab sa-con-portada' : 'sa-cuadro-cab'}>
          {portada ?? <h3>{title}</h3>}
          <button type="button" onClick={onClose} aria-label="Cerrar" className="ds-hover sa-cuadro-x">
            <X size={18} />
          </button>
        </div>
        <div className="sa-cuadro-cuerpo">{children}</div>
      </div>
    </div>
  )
}
export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 550, color: 'var(--color-text)' }}>
      {label}
      {children}
      {hint && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--color-muted)', lineHeight: 1.45 }}>{hint}</span>}
    </label>
  )
}
export function ConfirmModal({ title, body, confirmLabel, onCancel, onConfirm }: { title: string; body: string; confirmLabel: string; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  return (
    <ModalShell onClose={onCancel} title={title}>
      <p style={{ margin: '0 0 22px', fontSize: 15, color: 'var(--color-body)', lineHeight: 1.55 }}>{body}</p>
      {error && <div style={{ marginBottom: 14 }}><ErrorBox msg={error} /></div>}
      <div className="sa-acciones">
        <button type="button" onClick={onCancel} className="ds-hover" style={btnGhost}>Cancelar</button>
        <button
          type="button"
          className="ds-hover"
          disabled={enviando}
          onClick={async () => {
            setEnviando(true)
            setError('')
            try {
              await onConfirm()
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo completar la acción.')
              setEnviando(false)
            }
          }}
          style={{ ...btnPrimary, background: 'var(--color-error)', color: 'var(--color-bg)' }}
        >
          {enviando ? 'Confirmando…' : confirmLabel}
        </button>
      </div>
    </ModalShell>
  )
}

// ─── Formato ───────────────────────────────────────────────────────────────────
export function money(n: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)
}
export function date(iso: string): string {
  return new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

/** El logo de Órbita (el de public/logo.svg): planeta, aro abierto y satélite. */
export function OrbitLogo({ size = 28 }: { size?: number }) {
  return (
    <svg className="sa-logo" width={size} height={size} viewBox="0 0 30 30" fill="none" aria-hidden="true">
      <circle className="sa-logo-aro" cx="15" cy="15" r="13" strokeWidth="3.2" strokeDasharray="60 22" strokeLinecap="round" />
      <circle className="sa-logo-satelite" cx="25.5" cy="7.5" r="4" />
      <circle className="sa-logo-planeta" cx="15" cy="15" r="4.5" />
    </svg>
  )
}
