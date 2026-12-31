// Cliente del super panel (plataforma). Usa authedFetch, que inyecta el access
// token en memoria y refresca solo ante un 401. Pega directo al backend (mismo
// esquema que el resto del panel); al vivir en el apex, currentSlug() es null,
// así que no se manda X-Business-Slug.

import { authedFetch } from '@/lib/auth/authClient'
import type { InstagramArchivoSubido, InstagramEstadisticas, InstagramItemPublicacion, InstagramPublicacion, InstagramPublicacionComentada, InstagramRendimiento } from '@/lib/api'
import type { PreciosTurnos } from '@/modules/turnos/datos/planes'
import { enModoDemo } from './demo/modo'
import { NO_SE_CAMBIA_EN_LA_DEMO, SIEMPRE_A_LA_API, resolverDemo, type MetodoDemo } from './demo/resolver'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
/** Para que la página abra la conexión con la API mientras baja el panel: el primer pedido ya la encuentra hecha. */
export const ORIGEN_DE_LA_API = API_BASE.replace(/^(https?:\/\/[^/]+).*$/, '$1')

// Error con el código HTTP a mano: la pantalla decide qué decir según el
// código. El caso que importa es el 404 de ruta: la API desplegada es más
// vieja que el frontend y todavía no tiene ese módulo (pasó con Soporte el
// 21/09: el panel salió por Vercel antes que la API por Cloud Run). Sin el
// status, el superadmin mostraba "No se pudo cargar" como si fuera una caída.
export class PlatformApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
    this.name = 'PlatformApiError'
  }
}

// Sitio web: lo que el equipo edita de orbita.site (ver apps/api/src/sitio/).
// `publicado`, `borrador`, `config` y `tematica` viajan como JSON sin tipo: la
// API los guarda como documentos y el esquema es de la web. Antes de usarlos
// pasan por lib/sitio/normalizar.ts.
export type SitioEstado = {
  // Sube con cada borrador guardado y cada publicación. Se manda de vuelta al guardar:
  // si otra persona guardó en el medio, la API contesta 409 en vez de pisar su trabajo.
  version: number
  publicado: unknown
  publicadoAt: string | null
  publicadoPor: string | null
  borrador: unknown
  borradorAt: string | null
  borradorPor: string | null
  // Si hay una programación en curso, su temática es la que se ve hoy (no la publicada).
  programacionVigente: { id: string; nombre: string; hasta: string } | null
}
export type SitioVersionResumen = { id: string; numero: number; nota: string | null; autor: string; createdAt: string }
export type SitioVersionDetalle = SitioVersionResumen & { config: unknown }
export type SitioPlantilla = { id: string; nombre: string; descripcion: string | null; tematica: unknown; autor: string; createdAt: string; updatedAt: string }
// "tapada": le tocaría verse pero otra que empezó después la pisa.
export type EstadoDeProgramacion = 'programada' | 'en_curso' | 'tapada' | 'terminada' | 'apagada'
export type SitioProgramacion = {
  id: string
  nombre: string
  tematica: unknown
  // Instantes. `hasta` no entra: "hasta el 25 inclusive" es las 00:00 del 26 (ver lib/sitio/fechas.ts).
  desde: string
  hasta: string
  activa: boolean
  autor: string
  estado: EstadoDeProgramacion
  createdAt: string
  updatedAt: string
}
export type SitioPlantillaInput = { nombre: string; descripcion: string | null; tematica: unknown }
export type SitioProgramacionInput = { nombre: string; tematica: unknown; desde: string; hasta: string; activa: boolean }

// Search Console: cómo ve Google a una tienda (ver apps/api/src/search-console/).
export type GoogleResumen = {
  configurado: boolean
  aviso: string | null
  propiedad: string | null
  origen: string | null
  dominioPropio: { domain: string; estado: 'PENDIENTE' | 'VERIFICADO'; error: string | null; sitemapEnviadoAt: string | null } | null
  sitemapSubdominioAt: string | null
  periodo: { desde: string; hasta: string } | null
  rendimiento: { clics: number; impresiones: number; ctr: number; posicion: number } | null
  consultas: { consulta: string; clics: number; impresiones: number; posicion: number }[]
  paginas: { url: string; clics: number; impresiones: number }[]
  inicio: { veredicto: string | null; estado: string | null; ultimoRastreo: string | null; canonicalGoogle: string | null; robots: string | null } | null
  errores: string[]
}

export type GoogleSincronizacion = {
  configurado: boolean
  dominios: { domain: string; estado: 'no_configurado' | 'inactivo' | 'pendiente' | 'verificado'; mensaje?: string }[]
  subdominio: { ok: boolean; mensaje?: string } | null
}

// Correo del super panel (ver apps/api/src/platform/correo/).
export type CasillaCorreo = {
  id: string
  email: string
  name: string
  jobTitle: string | null
  phone: string | null
  whatsapp: string | null
  signatureImageUrl: string | null
  // La imagen es la firma completa (una tarjeta) y reemplaza a la de texto.
  signatureBanner: boolean
  // Si el dominio está verificado en Resend. null = no se pudo consultar.
  verified?: boolean | null
}
export type CasillaCorreoInput = Omit<CasillaCorreo, 'id' | 'verified'>

// Seguimiento a clientes (ver apps/api/src/platform/seguimiento/).
export type EtapaSeguimiento =
  | 'baja' | 'pago_pendiente' | 'pausada' | 'por_vencer' | 'bienvenida'
  | 'sin_productos' | 'sin_publicar' | 'se_enfrio' | 'probando' | 'sin_ventas' | 'vendiendo'
export type InfoDeEtapa = { etapa: EtapaSeguimiento; nombre: string; cuando: string }
export type FilaSeguimiento = {
  id: string
  name: string
  subdomain: string
  modulo: ModuloNegocio
  esTraslados: boolean
  etapa: EtapaSeguimiento
  // Le falta un mensaje por su etapa actual (no se le escribió por esta etapa en los últimos 30 días).
  pendiente: boolean
  createdAt: string
  publicada: boolean
  // Productos y pedidos en una tienda; destinos y consultas en Traslados; agendas o espacios y reservas en los otros módulos.
  cargados: number
  pedidos: number
  // El celular del dueño (solo dígitos). null: no hay a dónde escribirle.
  whatsapp: string | null
  owner: { name: string; email: string; lastAccessAt: string | null } | null
  // `estado`, solo si salió por WhatsApp: sent, delivered, read o failed. Los de antes del 30/12/2026 eran correos.
  // `respuesta`: el botón que tocó el dueño.
  ultimoSeguimiento: { etapa: EtapaSeguimiento | null; canal: 'whatsapp' | 'correo'; estado: string | null; respuesta: string | null; fecha: string; cantidad: number } | null
}
export type MensajeSeguimiento = {
  numero: string | null
  texto: string
  botones: { texto: string; hace: string }[]
  // Lo que dice Meta de esta plantilla (APPROVED, PENDING…). null: todavía no se le pidió.
  estado: string | null
  // Por qué no se puede mandar, dicho para leerlo. null: se puede.
  impedimento: string | null
}
type SeguimientoInput = { businessId: string; etapa: EtapaSeguimiento }
export type CorreoEnviado = {
  id: string
  fromEmail: string
  fromName: string
  to: string
  subject: string
  body: string
  status: 'SENT' | 'FAILED' | 'SIMULATED'
  error: string | null
  adminName: string
  createdAt: string
}
export type CorreoInput = { senderId: string; to: string; subject: string; body: string }
export type CorreoRecibido = {
  messageId: string
  folderId: string
  fromEmail: string
  fromName: string
  to: string
  subject: string
  summary: string
  receivedAt: string
  unread: boolean
}

// Marketing de Órbita en TikTok (ver apps/api/src/marketing/tiktok/).
// Instagram y WhatsApp de la empresa: se leen del negocio al que están conectados (ver apps/api/src/marketing/canales.service.ts).
export type MarketingCanales = {
  negocio: { nombre: string; subdominio: string } | null
  instagram:
    | { conectado: false }
    | {
        conectado: true; usuario: string | null; venceEl: string; diasRestantes: number; mensajesSinLeer: number
        /** Los permisos del kit de difusión que concedió la cuenta: sin ellos hay que volver a conectarla. */
        permisos: { publicar: boolean; comentarios: boolean; estadisticas: boolean }
      }
  whatsapp: { conectado: false } | { conectado: true; numero: string | null; dePrueba: boolean }
}
// Lo que se manda para publicar o programar en la cuenta de la empresa: de 1 a 10 elementos (varios forman un carrusel).
export type IgPublicacionInput = { caption: string; formato: 'cuadrado' | 'vertical'; items: InstagramItemPublicacion[] }
// Todo lo publicado en la cuenta de Instagram de la empresa, con sus números (ver instagram-contenido.service.ts).
// null = Instagram no dio ese número para esa publicación.
export type IgPublicacionDeLaCuenta = {
  id: string
  tipo: 'foto' | 'video' | 'carrusel'
  reel: boolean
  texto: string
  imagen: string | null
  enlace: string | null
  fecha: string | null
  likes: number
  comentarios: number
  vistas: number | null
  alcance: number | null
  guardados: number | null
  compartidos: number | null
}
// Los videos de la cuenta de TikTok de la empresa y sus números (ver tiktok.service.ts, contenidoDeLaCuenta).
export type TiktokVideo = {
  id: string
  titulo: string
  portada: string | null
  enlace: string | null
  fecha: string | null
  duracionSeg: number
  vistas: number
  likes: number
  comentarios: number
  compartidos: number
}
export type TiktokContenido = {
  /** null = a la conexión le falta el permiso `video.list`. */
  videos: TiktokVideo[] | null
  /** null = a la conexión le falta el permiso `user.info.stats`. */
  perfil: { seguidores: number; siguiendo: number; likes: number; videos: number } | null
  /** Los permisos de TikTok que la conexión no tiene. */
  faltan: string[]
}
// La bandeja de mensajes directos de Instagram de la empresa (ver apps/api/src/marketing/instagram-bandeja.service.ts).
export type IgConversacion = {
  id: string
  nombre: string
  avatar: string | null
  sinLeer: boolean
  ultimo: { texto: string; esMio: boolean; fecha: string } | null
  actualizadaEl: string
  /** En manos del equipo: la persona pidió alguien, el bot no supo o contestó alguien del equipo. Opcional: la API puede ir atrás. */
  bot?: { enManosDelEquipo: boolean; motivo: string | null }
}
/** El bot de ventas de la cuenta de Instagram de la empresa (Marketing → Instagram → Respuestas automáticas). */
export type IgBotVentas = {
  activo: boolean
  /** Prendido con otra cuenta de Instagram: no contesta en la conectada hasta volver a guardarlo. */
  prendidoConOtraCuenta: boolean
  cuentaConectada: string | null
  usarIa: boolean
  responderComentarios: boolean
  todosLosComentarios: boolean
  palabrasClave: string[]
  respuestasPublicas: string[]
  saludoComentario: string
  correosAviso: string[]
  estadoMeta: { preguntasFrecuentes: string; suscripcion: string; al: string } | null
  comentariosRecientes: { id: string; usuario: string | null; texto: string; privado: boolean; publico: boolean; error: string | null; createdAt: string }[]
  resumen: { charlasEsperandoAlEquipo: number; respuestasUltimos7Dias: number }
}
export type IgBotVentasInput = Omit<IgBotVentas, 'estadoMeta' | 'comentariosRecientes' | 'resumen' | 'prendidoConOtraCuenta' | 'cuentaConectada'>

// Bandeja del WhatsApp de la empresa (WhatsappVentasService.bandeja / charla).
export type WaRetomo = 'si' | 'nada' | 'fuera_de_plazo' | 'fallo'
export type WaBotEstado = 'DEFAULT' | 'ON' | 'OFF' | 'PAUSADO' | 'DERIVADO'
export type WaCharlaResumen = {
  waId: string
  nombre: string | null
  tienda: string | null
  ultimo: string
  fecha: string
  deNosotros: boolean
  botEstado?: WaBotEstado
  botMotivo?: string | null
  esSocio?: boolean
  /** Con cuál se la nombra en los avisos del teléfono (?charla=…). Falta si no hay una conversación, o si la API no se actualizó. */
  conversacionId?: string
}
export type WaMensajeBandeja = {
  id: string
  fecha: string
  deNosotros: boolean
  texto: string
  origen: 'chat' | 'dueno' | 'plantilla'
  estado?: string | null
  error?: string | null
  plantilla?: string
  tienda?: string
  porOrbi?: boolean
}

// Superadmin → Marketing → WhatsApp: el número de la empresa y Orbi atendiéndolo (apps/api/src/marketing/whatsapp-ventas).
export type WaSocio = { nombre: string; numero: string }
export type WaCharlaDelEquipo = {
  id: string
  nombre: string
  telefono: string | null
  estado: 'DERIVADO' | 'PAUSADO' | 'OFF'
  motivo: string | null
  desde: string | null
  ultimoMensaje: string | null
  ultimoMensajeAt: string | null
}
export type WaBotEmpresa = {
  conexion: { conectado: true; numero: string | null; desde: string } | { conectado: false }
  activo: boolean
  usarIa: boolean
  correosAviso: string[]
  sociosActivo: boolean
  socios: WaSocio[]
  /** Números que Orbi atiende como turismo / traslados desde el primer mensaje. Una API anterior no lo manda. */
  numerosTurismo?: WaSocio[]
  prendidoConOtroNumero: boolean
  resumen: { charlasEsperandoAlEquipo: number; respuestasUltimos7Dias: number }
  charlasDelEquipo: WaCharlaDelEquipo[]
  /** Crear tiendas charlando (docs/producto/ALTA-POR-WHATSAPP.md). */
  altaActiva?: boolean
  /** Los dueños manejan su tienda escribiéndole a este número. undefined = la API todavía no lo tiene. */
  duenosActivo?: boolean
  /** undefined = la API todavía no tiene el alta por WhatsApp. */
  alta?: WaAltaResumen | null
}
export type WaAltaResumen = {
  dias: number
  ultimos30Dias: { empezadas: number; creadas: number; canceladas: number; enCurso: number }
  tiendas: { nombre: string; url: string | null; telefono: string; creadaAt: string | null; pago: boolean; venceAt: string | null; estado: string | null }[]
}
export type WaBotEmpresaInput = Pick<WaBotEmpresa, 'activo' | 'usarIa' | 'correosAviso' | 'sociosActivo' | 'socios' | 'altaActiva' | 'duenosActivo' | 'numerosTurismo'>
export type IgMensaje = { id: string; sender: 'CUSTOMER' | 'STORE'; text: string; channel: string; createdAt: string }
export type TiktokEstado = {
  configurado: boolean
  conectado: boolean
  cuenta: { nombre: string | null; avatar: string | null; permisos: string[]; conectadaEl: string; renovacionVenceEl: string } | null
}
export type TiktokCreador = {
  avatar: string | null
  usuario: string
  nombre: string
  privacidades: string[]
  comentariosDeshabilitados: boolean
  duetosDeshabilitados: boolean
  stitchDeshabilitado: boolean
  duracionMaximaSeg: number
}
export type TiktokPublicacion = {
  id: string
  publishId: string
  title: string
  privacyLevel: string
  videoUrl: string
  status: string
  failReason: string | null
  postId: string | null
  createdAt: string
}
export type TiktokPublicar = {
  title: string
  videoUrl: string
  privacyLevel: string
  disableComment?: boolean
  disableDuet?: boolean
  disableStitch?: boolean
  brandContent?: boolean
  brandOrganic?: boolean
  isAigc?: boolean
}

// ─── Marketing → Leads (apps/api/src/marketing/leads) ─────────────────────────
export type LeadRubro = 'TIENDA' | 'TURNOS' | 'ALQUILERES' | 'GIMNASIO' | 'POS'
export type LeadClasificacion = 'POTENCIAL_LOCAL' | 'PILOTO' | 'LEAD'
export type LeadEstado = 'NUEVO' | 'CONTACTADO' | 'RESPONDIO' | 'DEMO' | 'PILOTO_ACTIVO' | 'CLIENTE' | 'DESCARTADO' | 'NO_CONTACTAR'

export type MarketingLead = {
  id: string
  clave: string | null
  placeId?: string | null
  rubro: LeadRubro
  subrubro: string
  clasificacion: LeadClasificacion
  negocio: string
  zona: string
  departamento: string
  localidad: string
  telefono: string | null
  whatsappUrl: string | null
  instagram: string | null
  webActual: string | null
  resenas: string | null
  direccion: string | null
  fuente: string | null
  contactado: boolean
  contactadoPor: string | null
  contactadoAt: string | null
  estado: LeadEstado
  asignadoA: string | null
  notas: string | null
  createdAt: string
  updatedAt: string
}

export type MarketingLeadsResumen = {
  total: number
  contactados: number
  potencialesLocales: number
  maxPilotosPorRubro: number
  porRubro: Record<LeadRubro, { total: number; contactados: number; pilotos: number; maxPilotos: number; potencialesLocales: number }>
}

export type MarketingLeadsRespuesta = {
  resumen: MarketingLeadsResumen
  leads: MarketingLead[]
}

export type CrearLeadInput = {
  rubro: LeadRubro
  subrubro: string
  clasificacion?: LeadClasificacion
  negocio: string
  localidad: string
  telefono?: string
  instagram?: string
  webActual?: string
  direccion?: string
  asignadoA?: string
  notas?: string
}

export type ActualizarLeadInput = {
  rubro?: LeadRubro
  subrubro?: string
  clasificacion?: LeadClasificacion
  negocio?: string
  localidad?: string
  telefono?: string | null
  instagram?: string | null
  webActual?: string | null
  direccion?: string | null
  contactado?: boolean
  estado?: LeadEstado
  asignadoA?: string | null
  notas?: string | null
}

export type RubroLeadBusqueda = Exclude<LeadRubro, 'TIENDA'>

export type MarketingLeadBusqueda = {
  id: string
  claveConsulta: string
  rubro: RubroLeadBusqueda
  localidad: string
  termino: string
  pagina: number
  fuente: string
  encontrados: number
  nuevos: number
  duplicados: number
  ejecutadoPor: string | null
  ejecutadoAt: string
}

export type MarketingLeadsBusquedasEstado = {
  serperConfigurado: boolean
  totalPlanificadas: number
  totalHechas: number
  totalPendientes: number
  porRubro: Record<RubroLeadBusqueda, { hechas: number; totales: number; pendientes: number }>
  localidades: string[]
  ultimasBusquedas: MarketingLeadBusqueda[]
}

export type BuscarLeadsInput = {
  rubro?: 'TODOS' | RubroLeadBusqueda
  localidad?: string
  maxConsultas?: number
  forzarRebusqueda?: boolean
}

export type BuscarLeadsResultado = {
  consultasEjecutadas: number
  consultasOmitidas: number
  pendientesRestantes: number
  encontrados: number
  nuevos: number
  duplicados: number
  errores: number
  detalle: Array<{
    claveConsulta: string
    rubro: RubroLeadBusqueda
    localidad: string
    termino: string
    encontrados: number
    nuevos: number
    duplicados: number
    error?: string
  }>
}

export type McpSolicitud = { cliente: string; retorno: string; permisos: string[]; dominios: string[]; usuario: string }

export type VideoEstado = 'PENDIENTE' | 'APROBADO' | 'PUBLICADO' | 'RECHAZADO'
export type VideoTipo = 'MARKETING' | 'TUTORIAL'
export type VideoControl = { nombre: string; ok: boolean; detalle: string }
export type VideoDeCola = {
  id: string; tipo: VideoTipo; titulo: string; formato: 'REEL_9_16' | 'CUADRADO' | 'HORIZONTAL_16_9'; guion: string; caption: string
  duracionSeg: number | null; bytes: number; estado: VideoEstado; controles: VideoControl[]; url: string
  tutorialId: string | null
  /** Si es una versión mejorada de otro video de la cola, el original. */
  mejoraDeId: string | null
  comentarios: number
  aprobadoAt: string | null; publicaciones: { destino: 'tiktok' | 'instagram'; id: string; fecha: string }[]
  expiraAt: string | null; createdAt: string
  /** Qué puede hacer QUIEN MIRA con este video (el servidor nunca dice quién aprobó ni qué falta). */
  puedeAprobar?: boolean; puedeRechazar?: boolean; puedeDesaprobar?: boolean; yaAprobaste?: boolean; esTuyo?: boolean
}
export type VideoComentario = { id: string; autor: string; texto: string; fecha: string; esTuyo: boolean }
export type TutorialEstado = 'FALTA' | 'EN_PROCESO' | 'EN_REVISION' | 'HECHO'
export type ResponsableTutorial = 'ALAN' | 'MATEO' | 'ALE'
/** De qué módulo es cada tutorial (MODULOS_TUTORIAL en apps/api/src/marketing/videos/tutoriales.service.ts). */
export type ModuloTutorial = 'tienda' | 'turnos' | 'alquileres' | 'gimnasio'
export type TutorialDeLaLista = {
  id: string; grupo: string; titulo: string; estado: TutorialEstado; asignadoA: ResponsableTutorial | null; opcional: boolean; prioridadAlta: boolean
  /** La API de antes de los módulos no lo manda (el frontend sale antes que la API): sin él, es de Tienda. */
  modulo?: ModuloTutorial
  notas: string | null; videoId: string | null; updatedAt: string
  /** El video en YouTube (lo carga el Claude de cada persona por el conector) y las pantallas del panel donde se ofrece. */
  youtubeId: string | null; pantallas: string[]
}
export type TutorialesRespuesta = {
  resumen: { total: number; hechos: number; enRevision: number; enProceso: number; faltan: number }
  tutoriales: TutorialDeLaLista[]
}

// ─── La demostración ─────────────────────────────────────────────────────────
// Con la cuenta de demostración (rol REVISOR: la que se les da a Apple y a
// Google para revisar la app) nada de este archivo sale a la red: lo contesta
// lib/platform/demo con negocios y consultas inventados. La API igual le niega
// todo a esa cuenta; esto es lo que hace que vea un superadmin andando y no una
// pantalla de errores. El interruptor lo maneja AuthContext (ver demo/modo.ts).
//
// Pasa por acá todo lo que piden getJSON, getJSONConMensaje y sendJSON. La
// única excepción es elegir una contraseña propia con la temporal, que va a la
// API de verdad (SIEMPRE_A_LA_API).
const loContestaLaDemo = (path: string): boolean => enModoDemo() && path !== SIEMPRE_A_LA_API

function desdeLaDemo<T>(metodo: MetodoDemo, path: string, body?: unknown): T {
  const r = resolverDemo(metodo, path, body)
  if (!r.ok) throw new PlatformApiError(r.status, r.mensaje)
  return r.datos as T
}

// Las dos subidas de archivos (la foto de Instagram y la imagen de la firma) llaman a authedFetch por su cuenta,
// sin pasar por sendJSON: se frenan acá para que en la demostración tampoco salgan a la red.
function sinSubidasEnLaDemo(): void {
  if (enModoDemo()) throw new PlatformApiError(403, NO_SE_CAMBIA_EN_LA_DEMO)
}

async function getJSON<T>(path: string): Promise<T> {
  if (loContestaLaDemo(path)) return desdeLaDemo<T>('GET', path)
  const res = await authedFetch(`${API_BASE}${path}`, { method: 'GET' })
  if (!res.ok) throw new PlatformApiError(res.status, `Platform API ${res.status}`)
  return (await res.json()) as T
}

// Igual que getJSON, pero el error lleva el motivo que dio el servidor (por ejemplo "Falta autorizar los comentarios:
// volvé a conectar Instagram"), que la pantalla muestra tal cual en vez de un "Platform API 403".
async function getJSONConMensaje<T>(path: string): Promise<T> {
  if (loContestaLaDemo(path)) return desdeLaDemo<T>('GET', path)
  const res = await authedFetch(`${API_BASE}${path}`, { method: 'GET' })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = (data as { message?: string | string[] } | null)?.message
    throw new PlatformApiError(res.status, Array.isArray(msg) ? msg.join('. ') : (msg ?? `Platform API ${res.status}`))
  }
  return data as T
}

async function sendJSON<T>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  if (loContestaLaDemo(path)) return desdeLaDemo<T>(method, path, body)
  const res = await authedFetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    // class-validator devuelve `message` como array cuando falla más de una
    // regla; sin esto el usuario veía "[object Object]" en vez del motivo.
    const msg = (data as { message?: string | string[] })?.message
    throw new PlatformApiError(res.status, Array.isArray(msg) ? msg.join('. ') : (msg ?? `Platform API ${res.status}`))
  }
  return data as T
}

// ─── Tipos (subconjunto de lo que el backend devuelve, lo que se renderiza) ──

// Códigos de descuento de plataforma: los que Órbita le hace a un negocio
// sobre su suscripción (no los que un negocio le hace a sus compradores).
export type DiscountCodeEstado = 'ACTIVO' | 'DESACTIVADO' | 'VENCIDO' | 'AGOTADO'

export interface EnvioDescuento {
  enviados: number
  total: number
  resultados: { email: string; enviado: boolean }[]
}

export interface DiscountLimits {
  amountBase: number
  minAmount: number
  maxPercentOff: number
}

export interface DiscountCodeRow {
  id: string
  code: string
  percentOff: number
  maxUses: number | null
  usedCount: number
  isActive: boolean
  expiresAt: string | null
  includesAdvancedAddon: boolean
  note: string | null
  createdBy: string | null
  createdAt: string
  estado: DiscountCodeEstado
}

export interface DiscountRedemptionRow {
  id: string
  email: string
  businessId: string | null
  businessName: string | null
  amountBase: number
  amountFinal: number
  createdAt: string
}

export interface DiscountCodeDetail extends DiscountCodeRow {
  redemptions: DiscountRedemptionRow[]
}

// Campañas de precio congelado (ver PriceCampaign en schema.prisma).
export type PriceCampaignEstado = 'ACTIVA' | 'APAGADA' | 'VENCIDA' | 'AGOTADA' | 'PROGRAMADA'
export interface PriceCampaignRow {
  id: string
  name: string
  code: string | null
  isPublic: boolean
  isActive: boolean
  priceBase: number
  priceAdvanced: number
  months: number
  maxSlots: number | null
  usedSlots: number
  showCounter: boolean
  startsAt: string | null
  endsAt: string | null
  note: string | null
  createdAt: string
  estado: PriceCampaignEstado
  businesses: { businessId: string; name: string; subdomain: string; plan: string; frozenAmount: number | null; frozenChargesLeft: number; createdAt: string }[]
}
export interface PriceCampaignList {
  // Precios de lista por mes y el mínimo que cobra Mercado Pago: un precio
  // congelado tiene que quedar entre los dos.
  list: { base: number; avanzado: number; minAmount: number }
  // Los seis planes con su precio de lista vigente, los valores con los que
  // nació el sistema y cuándo se editaron por última vez (null = nunca).
  plans: Record<PlanPriceKey, { amount: number; months: number }>
  planDefaults: Record<PlanPriceKey, number>
  plansUpdatedAt: string | null
  // Turnos: grupo de rubros × plan, por mes (modules/turnos/datos/planes.ts).
  turnos: PreciosTurnos
  turnosDefaults: PreciosTurnos
  turnosUpdatedAt: string | null
  campaigns: PriceCampaignRow[]
}
/** Un módulo en el alta: si se puede crear y si su alta ya crea el negocio de verdad (listo). */
export interface AltaModuloFila { modulo: 'tienda' | 'turnos' | 'alquileres' | 'gimnasio' | 'traslados' | 'pos'; activo: boolean; listo: boolean; deFabrica: boolean; updatedAt: string | null }
export type PlanPriceKey = 'mensual' | 'semestral' | 'anual' | 'mensualAvanzado' | 'semestralAvanzado' | 'anualAvanzado'
export type PlanPricesInput = Record<PlanPriceKey, number>
export interface PriceCampaignInput {
  name: string
  priceBase: number
  priceAdvanced: number
  months: number
  maxSlots: number | null
  showCounter: boolean
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  note: string | null
}

export interface CreateDiscountCodeInput {
  code: string
  percentOff: number
  maxUses?: number | null
  expiresAt?: string | null
  includesAdvancedAddon?: boolean
  note?: string | null
}

export interface UpdateDiscountCodeInput {
  percentOff?: number
  maxUses?: number | null
  isActive?: boolean
  expiresAt?: string | null
  includesAdvancedAddon?: boolean
  note?: string | null
}

export type BusinessStatus = 'draft' | 'active' | 'paused'

// La cartera (GET /platform/cartera): los negocios reales con su plan, si pagan y renovaron, cómo vienen armando, cómo
// venden, su tamaño y su contacto. Es lo único de los negocios que ve el rol MARKETING, y no trae plata: ni lo que
// paga cada uno ni lo que vende (apps/api/src/platform/cartera.ts).
export type ArmadoDeNegocio = 'bienvenida' | 'sin_productos' | 'sin_publicar' | 'se_enfrio' | 'sin_ventas' | 'vendiendo'
export interface PagoDeCartera {
  /** De dónde sale la suscripción: la paga el negocio, es la prueba gratis o una cortesía del equipo. */
  tipo: 'paga' | 'prueba' | 'cortesia'
  /** Cómo está hoy: al día, con el pago vencido (los días de gracia), suspendida por no pagar o dada de baja. */
  estado: 'al_dia' | 'vencido' | 'suspendida' | 'baja'
  /** Cuántos cobros se le aprobaron. Con dos o más, renovó. */
  pagos: number
  /** Empezó con la prueba gratis y después pagó. */
  vinoDePrueba: boolean
  /** Hasta cuándo llega el período actual. */
  hasta: string
  /** Débito automático: se renueva sin que nadie haga nada. */
  renuevaSolo: boolean
}
export interface FilaDeCartera {
  id: string
  name: string
  industry: string
  subrubros: string[]
  modulo: ModuloNegocio
  createdAt: string
  /** FULL: tienda online, vende y cobra. SHOWCASE: vidriera, solo catálogo. */
  mode: 'FULL' | 'SHOWCASE'
  /** Si atiende en un local. null: no lo dijo en el alta. */
  localFisico: boolean | null
  /** Productos en una tienda; en Turnos, Alquileres y Gimnasio, lo que se reserva. */
  cargado: number
  /** Personas que entran al panel, contando a la dueña o al dueño. */
  equipo: number
  plan: { clave: string; turnos: string | null; turnosAvanzado: boolean } | null
  /** null: no tiene suscripción. */
  pago: PagoDeCartera | null
  armado: ArmadoDeNegocio
  pausada: boolean
  ultimoAcceso: string | null
  /** La última vez que el equipo le escribió un correo desde el panel. null: nunca. */
  ultimoCorreo: string | null
  owner: { name: string; email: string } | null
  contact: { email: string | null; whatsapp: string | null; instagram: string | null; tiktok: string | null; facebook: string | null }
  store: { subdomain: string; customDomains: string[] }
}
export interface Cartera { data: FilaDeCartera[]; total: number }

// Escribirle a los negocios de la cartera, a uno o a varios (apps/api/src/platform/correo/a-negocios.ts). Viajan ids
// de negocios, nunca direcciones: a quién se le escribe lo resuelve la API, y cada negocio recibe su propio correo
// con su nombre, su negocio y la dirección de su tienda completados.
export type CorreoANegociosInput = { senderId: string; businessIds: string[]; subject: string; body: string }
/** Cómo le fue a cada negocio. `repetido`: ese mismo correo ya le había salido hace unos minutos, y no se le mandó otra vez. */
export interface ResultadoDeNegocio {
  businessId: string
  negocio: string | null
  /** A qué dirección fue, o iba. */
  to: string | null
  estado: 'enviado' | 'simulado' | 'sin_email' | 'repetido' | 'no_esta' | 'tope' | 'fallo'
  error: string | null
}
export interface EnvioANegocios { resultados: ResultadoDeNegocio[]; enviados: number; simulated: boolean }
/** Cuántos correos se pueden mandar todavía hoy desde el panel, entre todo el equipo. */
export interface CupoDeCorreo { tope: number; quedan: number }

export interface Overview {
  businesses: {
    total: number
    active: number
    paused: number
    draft: number
    newLast30Days: number
    /** Negocios de prueba y la demo: aparte, no están sumados en ninguna cifra de arriba. */
    test: number
    byMode: Record<string, number>
    byIndustry: { industry: string; count: number }[]
  }
  subscriptions: {
    byStatus: Record<string, number>
    byOrigin: Record<string, number>
    mrr: number
    currency: string
  }
  domains: {
    subdomainsInUse: number
    customBySource: Record<string, number>
    expiringSoon: number
  }
  generatedAt: string
}

export interface BusinessRow {
  id: string
  name: string
  /** De prueba del equipo o la demo pública: no cuenta en las métricas. */
  esPrueba: boolean
  /** Sin configuración de reservas es una tienda; si no, el módulo de esa configuración. */
  modulo: ModuloNegocio
  subdomain: string
  industry: string
  mode: string
  status: BusinessStatus
  createdAt: string
  owner: { name: string; email: string; lastAccessAt: string | null } | null
  subscription: { status: string; plan: string; origin: string; amount: number; currentPeriodEnd: string } | null
  customDomain: string | null
  counts: { products: number; orders: number; customers: number }
}

export type TipoDeNegocios = 'reales' | 'pruebas'

/** POS todavía no existe como módulo: el filtro está y hoy no trae ninguno. */
export type ModuloNegocio = 'TIENDA' | 'TURNOS' | 'ALQUILERES' | 'GIMNASIO' | 'POS'

export interface BusinessList {
  data: BusinessRow[]
  total: number
  page: number
  limit: number
  /** Cuántos hay de cada tipo, sin importar el filtro de la lista. */
  tipos: { reales: number; pruebas: number }
  /** Cuántos hay de cada módulo dentro del tipo elegido, sin el buscador. */
  modulos: Record<ModuloNegocio, number>
}

export interface BusinessDetail {
  id: string
  name: string
  industry: string
  subrubros: string[]
  description: string | null
  subdomain: string
  mode: string
  status: BusinessStatus
  /** Moderación: la tienda sigue en línea, pero Órbita no la ofrece a Google ni al directorio. */
  hiddenFromSearch: boolean
  hiddenFromSearchReason: string | null
  /** De prueba del equipo: sigue funcionando pero no cuenta en las métricas. */
  isTest: boolean
  /** La demo pública: ya está aparte de los reales y no se marca a mano. */
  isDemo: boolean
  createdAt: string
  team: { id: string; name: string; email: string; role: string; status: string; lastAccessAt: string | null; emailVerified: boolean }[]
  branches: { id: string; name: string; isDefault: boolean }[]
  subscription: {
    status: string
    plan: string
    /** Solo Turnos: el plan que eligió en el alta. */
    turnosPlan: string | null
    /** Solo Turnos: si sumó el Avanzado (en Centro viene incluido). */
    turnosAvanzado?: boolean
    origin: string
    amount: number
    currency: string
    currentPeriodStart: string
    currentPeriodEnd: string
    grantReason: string | null
    grantedBy: { name: string; email: string } | null
    payments: { id: string; amount: number; status: string; periodStart: string; periodEnd: string; paidAt: string | null; failedReason: string | null }[]
  } | null
  customDomains: { domain: string; source: string; status: string; sslStatus: string; dnsVerified: boolean; expiresAt: string | null; autoRenew: boolean }[]
  metrics: {
    products: number
    customers: number
    orders: number
    salesAllTime: number
    ordersLast30Days: number
    salesLast30Days: number
  }
  activity: { action: string; details: unknown; admin: { name: string; email: string } | null; createdAt: string }[]
}

export interface DomainsList {
  subdomains: { subdomain: string; fullHost: string; businessId: string; businessName: string; mode: string; status: BusinessStatus }[]
  customDomains: {
    domain: string
    businessId: string
    businessName: string
    source: string
    status: string
    sslStatus: string
    dnsVerified: boolean
    purchasedAt: string | null
    expiresAt: string | null
    autoRenew: boolean
  }[]
}

export interface OwnerRow {
  id: string
  name: string
  email: string
  emailVerified: boolean
  /** El teléfono que cargó en el alta (BusinessConfig.whatsapp); null si lo borró. */
  phone: string | null
  lastAccessAt: string | null
  business: { id: string; name: string; subdomain: string; status: BusinessStatus } | null
}

// Estado de Orbi (IA): si el proveedor falla de forma sostenida, se apaga para
// todos los negocios hasta que un admin lo rehabilita (ver Orbi.tsx).
export interface OrbiEstadoResponse {
  estado: {
    status: 'ACTIVE' | 'MAINTENANCE'
    reason: string | null
    detail: string | null
    trippedAt: string | null
    /** 'auto' o el id del admin que lo puso. */
    trippedBy: string | null
    lastOkAt: string | null
  }
  fallasUltimaHora: number
  ultimasFallas: { surface: string; category: string; httpStatus: number | null; detail: string; createdAt: string }[]
}
export type OrbiRehabilitarResultado = { ok: true } | { ok: false; categoria: string; detalle: string }

// Uso de Orbi (Orbi → Uso). Espejo de ResumenDeUso, DetalleDeNegocio y
// FichaDeTurno de apps/api/src/platform/orbi-uso/orbi-uso.service.ts: si
// cambian allá, cambian acá. Solo el superadmin: acá viajan USD, tokens y créditos.
export interface OrbiUsoResumen {
  mes: string
  /** ORBI_LECTURA_CONVERSACIONES === 'on': si se puede abrir el texto de un chat. */
  lecturaHabilitada: boolean
  kpis: {
    mensajes: number
    /** null = ningún mensaje del mes tiene costo medido (los de antes del 4/10/2026 no lo guardaban): se muestra "Sin dato", no USD 0. */
    costoUsd: number | null
    creditos: number | null
    /** Mensajes (sin contar los frenados por cupo) sin costo medido. */
    mensajesSinCosto: number
    promptTokens: number
    cachedTokens: number
    completionTokens: number
    thinkingTokens: number
    latenciaP50: number | null
    latenciaP95: number | null
    ttftP50: number | null
    errores: number
    /** Rechazados por el cupo mensual en créditos. */
    frenadosPorCupoMensual: number
    /** Rechazados por el tope diario de mensajes del negocio. */
    frenadosPorTopeDiario: number
    conGroq: number
    accionesPropuestas: number
    accionesConfirmadas: number
    accionesRechazadas: number
    escriturasRechazadas: number
    /** Mensajes que Orbi contestó con la frase fija de fuera de alcance. Opcional: la API de antes del 4/10/2026 no lo manda. */
    fueraDeAlcance?: number
  }
  serie: { dia: string; mensajes: number; costoUsd: number | null }[]
  acciones: { tools: string; mensajes: number; costoPromedioUsd: number | null; costoTotalUsd: number | null; entradaPromedio: number; latenciaPromedio: number }[]
  negocios: { businessId: string; nombre: string; mensajes: number; costoUsd: number | null; creditos: number | null; mensajesSinCosto: number; cupo: number; porcentaje: number }[]
}

export interface OrbiUsoNegocio {
  mes: string
  businessId: string
  nombre: string
  /** CupoDelNegocio de cupo-orbi.service.ts. */
  cupo: { mes: string; base: number; ajustes: number; total: number; avanzado: boolean }
  usados: number
  porcentaje: number
  ajustes: { id: string; creditos: number; motivo: string; admin: string; fecha: string }[]
  miembros: {
    memberId: string
    nombre: string
    mensajes: number
    costoUsd: number | null
    creditos: number | null
    mensajesSinCosto: number
    promptTokens: number
    completionTokens: number
    latenciaP50: number | null
    topePorcentaje: number | null
  }[]
}

export interface OrbiFichaTurno {
  id: string
  fecha: string
  memberId: string
  miembro: string
  conversationId: string | null
  section: string | null
  module: string | null
  model: string | null
  provider: string | null
  status: string
  errorCategory: string | null
  promptTokens: number | null
  cachedTokens: number | null
  completionTokens: number | null
  thinkingTokens: number | null
  latencyMs: number
  ttftMs: number | null
  rounds: number
  toolsUsed: string[]
  actionsProposed: number
  actionsConfirmed: number
  actionsRejected: number
  writesRejected: number
  costUsd: number | null
  toolsCostUsd: number | null
  credits: number | null
  /** Json de la base: OrbiCaracteresDelContexto o null en filas viejas. Se lee con contextoDe() (superadmin/orbiUsoFormato.ts). */
  contextChars: unknown
  /** Json de la base: OrbiPasoDelTurno[] o null en filas viejas. Se lee con pasosDe() (superadmin/orbiUsoFormato.ts). */
  steps: unknown
}

/** Forma de cada paso de `steps` (PasoDelTurno de apps/api/src/orbi/turno/motor-de-turno.ts). */
export interface OrbiToolDelPaso { name: string; tipo: 'lectura' | 'propuesta' | 'rechazada'; ms: number; ok: boolean }
export interface OrbiPasoDelTurno {
  n: number
  provider: string | null
  model: string | null
  promptTokens: number | null
  cachedTokens: number | null
  completionTokens: number | null
  thinkingTokens: number | null
  ms: number
  tools: OrbiToolDelPaso[]
}
/** Tamaño de lo que se manda en la primera vuelta, en caracteres (ficha-del-turno.ts). */
export interface OrbiCaracteresDelContexto { system: number; tools: number; history: number; message: number }

export type OrbiMotivoDeLectura = 'soporte' | 'abuso' | 'calidad'
export interface OrbiConversacionAbierta {
  id: string
  titulo: string | null
  businessId: string
  memberId: string
  mensajes: { rol: 'user' | 'assistant'; texto: string; fecha: string | null }[]
}

// REVISOR: la cuenta de demostración que se les da a Apple y a Google para revisar la app. No es del equipo: la API
// le niega todo salvo su propia sesión y la web le muestra datos de ejemplo (lib/platform/demo).
export type PlatformAdminRole = 'SUPERADMIN' | 'OPERATOR' | 'MARKETING' | 'REVISOR'

export interface AdminRow {
  id: string
  name: string
  email: string
  role: PlatformAdminRole
  jobTitle: string | null
  // Correo personal (Gmail, etc.): a donde viaja la contraseña temporal y, además del de la cuenta, el código de acceso.
  personalEmail: string | null
  isActive: boolean
  hasPassword: boolean
  // Tiene una contraseña temporal sin cambiar (todavía no eligió una propia).
  hasTempPassword: boolean
  hasGoogle: boolean
  lastAccessAt: string | null
  createdAt: string
  // Lo que un superadmin le habilitó sin cambiarle el rol (modules/superadmin/permisos.ts). Una API vieja no lo manda.
  permisos?: string[]
}

export interface UpsertAdminInput {
  name: string
  email: string
  role: PlatformAdminRole
  jobTitle?: string
  // Ausente = no se toca; vacío = se borra.
  personalEmail?: string
  // Ausente = no se tocan. A un superadmin la API no le guarda ninguno: ya puede todo.
  permisos?: string[]
}

export interface LogRow {
  id: string
  admin: { id: string; name: string; email: string }
  action: string
  targetType: string
  targetId: string
  businessName: string | null
  details: unknown
  createdAt: string
}

export interface LogsList {
  data: LogRow[]
  total: number
  page: number
  limit: number
}

export interface GrantCompInput {
  currentPeriodEnd: string
  grantReason: string
}

export interface SubscriptionRow {
  businessId: string
  status: string
  origin: string
  plan: string
  amount: number
  currency: string
  currentPeriodStart: string
  currentPeriodEnd: string
  grantReason: string | null
}

export interface SubscriptionListRow {
  businessId: string
  business: { id: string; name: string; subdomain: string } | null
  status: string
  origin: string
  plan: string
  amount: number
  currency: string
  currentPeriodEnd: string
  grantReason: string | null
}

export type SeriesRange = 7 | 30 | 90 | 180

export interface GrowthPoint { date: string; businesses: number; subscriptions: number }
export interface RevenuePoint { date: string; amount: number }
export interface BusinessSeriesPoint { date: string; orders: number; sales: number; newCustomers: number }

export interface BusinessProductRow {
  id: string
  name: string
  categoryName: string | null
  status: string
  basePrice: number
  totalStock: number
}

export interface BusinessReviewRow {
  id: string
  productName: string
  customerName: string
  text: string
  status: string
  isVerified: boolean
  createdAt: string
}

export interface MailTemplateRow {
  id: string
  label: string
  group: 'Cuenta' | 'Equipo' | 'Pedidos' | 'Plataforma' | 'Punto de venta'
  subject: string
}

export interface MailTemplatePreview {
  subject: string
  html: string
}

// ─── Endpoints ───────────────────────────────────────────────────────────────

// ─── Analítica del wizard de onboarding ──────────────────────────────────────
// El tramo anónimo del alta: gente que todavía no tiene cuenta (ver
// apps/api/src/wizard-analytics).

export interface WizardFunnelStep {
  step: number
  stepName: string
  sessions: number
  pctDelTotal: number
  perdidos: number
  pctCaida: number
  peorPaso: boolean
}

/** De dónde llega la gente a orbita.site y cuánto avanza en el alta (wizard-analytics/origen.ts). */
export interface WizardOrigen {
  origen: string
  etiqueta: string
  visitas: number
  personas: number
  entraron: number
  completaron: number
  salieronAPagar: number
}
export interface WizardOrigenes {
  personas: number
  visitas: number
  filas: WizardOrigen[]
}

export interface WizardFunnel {
  pasos: WizardFunnelStep[]
  sesiones: number
  completaron: number
  pctConversion: number
}

export interface WizardFieldFriction {
  field: string
  stepName: string
  sesiones: number
  medianaSegundos: number
  sesionesConError: number
  sesionesAbandonadas: number
  reintentosPromedio: number
  indiceFriccion: number
  desglose: { errores: number; lentitud: number; abandono: number; reintentos: number }
}

export interface WizardFriction {
  campos: WizardFieldFriction[]
  /** Campos con datos pero con menos personas que `muestraMinima`. */
  insuficientes: number
  muestraMinima: number
}

export interface WizardAiOverview {
  turnos: number
  sesionesConOrbi: number
  pctAdopcion: number
  turnosPorSesion: number
  latenciaP50Ms: number
  latenciaP95Ms: number
  pulgarArriba: number
  pulgarAbajo: number
  aperturas: number
  sugerenciasAplicadas: number
  sugerenciasPisadas: number
  pctSugerenciasQueSobrevivieron: number
  conversionConOrbi: number
  conversionSinOrbi: number
}

export interface WizardAiTopics {
  temas: { topic: string; turnos: number; pctBienRespondidas: number }[]
  sinClasificar: number
}

export interface WizardAiQuestion {
  id: string
  question: string
  answer: string
  stepName: string | null
  rubro: string | null
  topic: string | null
  answeredWell: boolean | null
  rating: number | null
  latencyMs: number | null
  createdAt: string
}


// ─── Auditoría interna (super admin → Auditoría) ────────────────────────────
// Inventario vivo de lo que hay que revisar de Órbita, con responsable, estado,
// informe y verificaciones por ítem. Ver PlatformAuditItem en el backend.
export type AuditArea = 'BACKEND' | 'FRONTEND' | 'TRANSVERSAL' | 'HALLAZGO'
export type AuditEstado = 'PENDIENTE' | 'EN_CURSO' | 'HECHO'
export type AuditSeveridad = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAJA' | 'INFO'

export interface AuditCheck { id: string; texto: string; hecho: boolean }
export interface AuditAdminRef { id: string; name: string }

export interface AuditItemRow {
  id: string
  key: string
  area: AuditArea
  grupo: string
  titulo: string
  ruta: string | null
  foco: string
  severidad: AuditSeveridad | null
  estado: AuditEstado
  checks: AuditCheck[]
  checksHechos: number
  orden: number
  esPersonalizado: boolean
  responsable: AuditAdminRef | null
  informeUrl: string | null
  notas: string | null
  // Markdown: cómo está hecho el módulo, qué se verificó, qué se encontró.
  informe: string | null
  hechoPor: AuditAdminRef | null
  hechoAt: string | null
  actualizadoPor: AuditAdminRef | null
  // Qué se hace con el ítem: lo propone quien revisa y lo lee Ale antes de dar
  // la orden final. null = todavía nadie opinó. Ver TabDecisiones.
  decision: AuditDecision | null
  decisionNota: string | null
  decisionPor: AuditAdminRef | null
  decisionAt: string | null
  updatedAt: string
}

export interface AuditResumen {
  total: number
  hechos: number
  enCurso: number
  pendientes: number
  sinResponsable: number
  hallazgosAbiertos: number
  porArea: Record<string, { total: number; hechos: number; enCurso: number }>
}

export interface AuditListado {
  items: AuditItemRow[]
  resumen: AuditResumen
  admins: AuditAdminRef[]
}

export type AuditDecision = 'HACER' | 'NO_HACER' | 'HABLAR'

export interface UpdateAuditItemInput {
  estado?: AuditEstado
  responsableId?: string | null
  informeUrl?: string | null
  notas?: string | null
  informe?: string | null
  checks?: { id: string; hecho: boolean }[]
  nuevosChecks?: string[]
  // null vuelve el ítem a "sin decidir" y borra la nota.
  decision?: AuditDecision | null
  decisionNota?: string | null
}

export interface CreateAuditItemInput {
  area: AuditArea
  grupo: string
  titulo: string
  ruta?: string | null
  foco: string
  severidad?: AuditSeveridad | null
  checks: string[]
}

// ─── Soporte (super admin → Soporte) ────────────────────────────────────────
// Las consultas que un negocio manda desde Configuración → Soporte de su
// panel, con el hilo de idas y vueltas con el equipo de Órbita. Mismos nombres
// que el DTO del backend (support module) y que el cliente del panel
// (lib/api.ts): si cambia uno, cambian los tres.
export type SupportCategory = 'DOMINIO' | 'FACTURACION' | 'TECNICO' | 'CUENTA' | 'OTRO'
export type SupportRequestStatus = 'OPEN' | 'ANSWERED' | 'CLOSED'
export type SupportMessageAuthor = 'MEMBER' | 'ADMIN'

export interface SupportAttachment {
  url: string
  name: string
  size?: number
  type?: string
}

export interface SupportMessageDto {
  id: string
  author: SupportMessageAuthor
  authorName: string
  authorTitle: string | null
  body: string
  attachments: SupportAttachment[]
  createdAt: string
}

export interface AdminSupportRow {
  id: string
  // Correlativo global ("Consulta #12"): es lo que el negocio ve en el mail y
  // lo que va a nombrar cuando escriba de nuevo.
  number: number
  category: SupportCategory
  subject: string
  status: SupportRequestStatus
  createdAt: string
  lastMessageAt: string
  messagesCount: number
  // PANEL: Configuración → Soporte con sesión. LANDING: formulario público de
  // orbita.site, sin sesión.
  source: 'PANEL' | 'LANDING' | 'WHATSAPP'
  // Si el email de quien escribe tiene cuenta de miembro en algún negocio.
  // Es el filtro "Con cuenta / Sin cuenta".
  hasAccount: boolean
  // Null en LANDING sin cuenta. En LANDING con cuenta es el negocio del
  // miembro con ese email: la consulta se le colgó a él y la ve en su panel.
  business: { id: string; name: string; subdomain: string } | null
  // Quién escribió, venga de donde venga. memberId null solo sin cuenta.
  contact: { name: string; email: string; memberId: string | null }
  lastMessage: { author: SupportMessageAuthor; excerpt: string; createdAt: string } | null
}

export interface AdminSupportDetail extends AdminSupportRow {
  contactPhone: string | null
  messages: SupportMessageDto[]
}

export interface SupportList {
  data: AdminSupportRow[]
  total: number
  page: number
  limit: number
  openCount: number
}

export interface SupportManualChapter {
  chapterId: string
  helpful: number
  notHelpful: number
  comments: { businessName: string; comment: string; helpful: boolean; createdAt: string }[]
}

export interface SupportSummary {
  open: number
  answered: number
  closed: number
  // Qué opinan los negocios de cada capítulo del manual (pulgar arriba/abajo
  // con comentario opcional). Se muestra al pie de Soporte porque es la otra
  // mitad de "en qué se traban": lo que preguntan y lo que no entendieron.
  manual: SupportManualChapter[]
}

// ─── «Notificaciones», al pie del menú (apps/api/src/notificaciones-app) ──────
// Cada persona elige las suyas; valen para todos sus teléfonos.

export interface TipoDeAviso { tipo: string; nombre: string; detalle: string; recibe: boolean }
export interface MisAvisos {
  /** Los que le corresponden a su rol, en el orden en que se muestran. */
  tipos: TipoDeAviso[]
  /** Si el aviso muestra los montos y lo que escribió la gente. */
  detalle: boolean
}
/** `tipo` es null en la prueba y en un aviso que ya no existe. `ir`: la pantalla del superadmin que abre. */
export interface AvisoRecibido { id: string; evento: string; tipo: string | null; titulo: string; cuerpo: string; ir: string; enviadoEn: string }

// ─── Control de costos (super admin → Costos) ─────────────────────────────
export interface CostProviderSummary {
  slug: string
  name: string
  color: string
  amountUsd: number
  previousAmountUsd: number
  deltaPercent: number
  sparkline: number[]
}

export interface CostOverviewResponse {
  month: string
  totalUsd: number
  previousTotalUsd: number
  deltaPercent: number
  providers: CostProviderSummary[]
}

export interface CostHistoryMonth {
  month: string
  totalUsd: number
  byProvider: Record<string, number>
}

export interface CostHistoryResponse {
  months: CostHistoryMonth[]
}

export interface CostProviderDetail {
  slug: string
  name: string
  color: string
  month: string
  amountUsd: number
  breakdown: Record<string, number>
  source: string
}

export interface CostBusinessRow {
  businessId: string
  businessName: string
  totalEstimatedUsd: number
  byCategory: Record<string, number>
  pctOfTotal: number
  aiRequests?: number
  aiTokens?: number
  emails?: number
  productos?: number
  clientes?: number
  pedidos?: number
}

export interface CostAiUsageRow {
  /** ai-assist, ai-variants, ai-scan, orbi-chat… */
  feature: string
  provider: string
  model: string | null
  requests: number
  promptTokens: number
  completionTokens: number
  costUsd: number
}

export interface CostAiUsageResponse {
  month: string
  rows: CostAiUsageRow[]
  totalUsd: number
}

export interface CostByBusinessResponse {
  month: string
  businesses: CostBusinessRow[]
}

export interface CostLimitRow {
  id: string
  provider: { slug: string; name: string; color: string } | null
  type: 'SPEND' | 'USAGE'
  category: string | null
  threshold: number
  unit: string
  alertAtPercent: number[]
  currentValue: number
  percent: number
  active: boolean
}

export interface CreateCostLimitInput {
  providerSlug?: string | null
  type: 'SPEND' | 'USAGE'
  category?: string | null
  threshold: number
  unit: string
  alertAtPercent: number[]
}

export interface CostAlertRow {
  id: string
  limit: { id: string; provider: { name: string; color: string } | null; type: string; threshold: number; unit: string }
  percentReached: number
  currentValue: number
  notifiedAt: string
  acknowledgedAt: string | null
}

export interface CostUsageItem {
  category: string
  value: number
  unit: string
  limit?: number
}

export interface CostUsageResponse {
  providers: Record<string, { slug: string; items: CostUsageItem[] }>
  updatedAt?: string
}

// Arma "?a=1&b=2" salteando lo vacío, para no mandar `status=` cuando el
// filtro está en "Todas".
function toQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v))
  })
  const q = qs.toString()
  return q ? `?${q}` : ''
}

export const platformApi = {
  overview: () => getJSON<Overview>('/platform/overview'),
  businesses: (params: { search?: string; status?: string; mode?: string; subscription?: string; tipo?: TipoDeNegocios; modulo?: ModuloNegocio; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v))
    })
    const q = qs.toString()
    return getJSON<BusinessList>(`/platform/businesses${q ? `?${q}` : ''}`)
  },
  business: (id: string) => getJSON<BusinessDetail>(`/platform/businesses/${id}`),
  cartera: () => getJSON<Cartera>('/platform/cartera'),
  suspendBusiness: (id: string, reason?: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/suspend`, 'POST', { reason }),
  reactivateBusiness: (id: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/reactivate`, 'POST'),
  markBusinessTest: (id: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/mark-test`, 'POST'),
  unmarkBusinessTest: (id: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/unmark-test`, 'POST'),
  hideBusinessFromSearch: (id: string, reason?: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/hide-from-search`, 'POST', { reason }),
  showBusinessInSearch: (id: string) => sendJSON<{ ok: true }>(`/platform/businesses/${id}/show-in-search`, 'POST'),
  arcaList: () => getJSON<{ businessId: string; cuit: string; razonSocial: string; puntoVenta: number; habilitadaAt: string | null }[]>('/platform/arca'),
  arcaHabilitar: (id: string, habilitar: boolean) => sendJSON<{ ok: true; aviso: string | null }>(`/platform/businesses/${id}/arca`, 'POST', { habilitar }),
  businessSearchConsole: (id: string) => getJSON<GoogleResumen>(`/platform/businesses/${id}/search-console`),
  syncBusinessSearchConsole: (id: string) => sendJSON<GoogleSincronizacion>(`/platform/businesses/${id}/search-console/sync`, 'POST'),
  marketingCanales: () => getJSON<MarketingCanales>('/platform/marketing/channels'),
  igConversaciones: () => getJSON<IgConversacion[]>('/platform/marketing/instagram/conversations'),
  igMensajes: (id: string) => getJSON<IgMensaje[]>(`/platform/marketing/instagram/conversations/${id}/messages`),
  igConectar: () => sendJSON<{ url: string }>('/platform/marketing/instagram/connect', 'POST'),
  igBot: () => getJSON<IgBotVentas | null>('/platform/marketing/instagram/bot'),
  igGuardarBot: (input: IgBotVentasInput) => sendJSON<IgBotVentas>('/platform/marketing/instagram/bot', 'PUT', input),
  igReactivarBot: (conversationId: string) => sendJSON<{ ok: true }>(`/platform/marketing/instagram/conversations/${conversationId}/bot`, 'POST'),
  waBot: () => getJSON<WaBotEmpresa | null>('/platform/marketing/whatsapp/bot'),
  waGuardarBot: (input: WaBotEmpresaInput) => sendJSON<WaBotEmpresa>('/platform/marketing/whatsapp/bot', 'PUT', input),
  // Bandeja del número de la empresa (solo lectura, solo superadmin): charlas, dueños y plantillas que mandó la API.
  waBandeja: () => getJSONConMensaje<{ charlas: WaCharlaResumen[] }>('/platform/marketing/whatsapp/bandeja'),
  waCharla: (waId: string) =>
    getJSONConMensaje<{ waId: string; mensajes: WaMensajeBandeja[]; botEstado?: WaBotEstado; botMotivo?: string | null; esSocio?: boolean }>(`/platform/marketing/whatsapp/bandeja/${encodeURIComponent(waId)}`),
  // `retomo`: al activarla, si Orbi ya le escribió para seguir con lo que quedó pendiente.
  waCambiarBotCharla: (waId: string, activo: boolean) =>
    sendJSON<{ ok: true; waId: string; botEstado: WaBotEstado; botMotivo: string | null; retomo?: WaRetomo }>(`/platform/marketing/whatsapp/bandeja/${encodeURIComponent(waId)}/bot`, 'PUT', { activo }),
  waCaptacion: () => getJSONConMensaje<CaptacionEstado | null>('/platform/marketing/whatsapp/captacion'),
  waCaptacionGuardar: (input: { activa: boolean; porDia: number }) => sendJSON<CaptacionEstado | null>('/platform/marketing/whatsapp/captacion', 'PUT', input),
  plantillasFlujo: () => getJSONConMensaje<{ captacion: { activa: boolean; pausa: string | null }; flujos: FlujoDePlantillas[] }>('/platform/marketing/whatsapp/captacion/flujo'),
  waReactivarBot: (conversationId: string) => sendJSON<{ ok: true; retomo?: WaRetomo }>(`/platform/marketing/whatsapp/conversations/${conversationId}/bot`, 'POST'),
  waConectar: (input: { code: string; phoneNumberId?: string; wabaId: string; businessId?: string }) =>
    sendJSON<{ connected: true; displayPhone: string | null; suscripta: boolean; coexistencia: boolean }>('/platform/marketing/whatsapp/embedded-signup', 'POST', input),
  waDesconectar: () => sendJSON<{ connected: false }>('/platform/marketing/whatsapp/connection', 'DELETE'),
  // Contenido de la cuenta: publicaciones, comentarios y estadísticas (mismas formas que Difusión en el panel de un negocio).
  igPublicacionesDeLaCuenta: () => getJSONConMensaje<IgPublicacionDeLaCuenta[]>('/platform/marketing/instagram/posts/account'),
  igPublicacionesDeOrbita: () => getJSONConMensaje<InstagramPublicacion[]>('/platform/marketing/instagram/posts'),
  igPublicar: (input: IgPublicacionInput) => sendJSON<InstagramPublicacion>('/platform/marketing/instagram/posts', 'POST', input),
  igProgramar: (input: IgPublicacionInput & { programarPara: string }) => sendJSON<InstagramPublicacion>('/platform/marketing/instagram/posts/schedule', 'POST', input),
  igContinuarPublicacion: (id: string) => sendJSON<InstagramPublicacion>(`/platform/marketing/instagram/posts/${id}/continuar`, 'POST'),
  igDescartarPublicacion: (id: string) => sendJSON<{ ok: true }>(`/platform/marketing/instagram/posts/${id}`, 'DELETE'),
  igSubirFoto: async (file: File): Promise<InstagramArchivoSubido> => {
    sinSubidasEnLaDemo()
    const form = new FormData()
    form.append('file', file, file.name)
    const res = await authedFetch(`${API_BASE}/platform/marketing/instagram/media/foto`, { method: 'POST', body: form })
    const data = (await res.json().catch(() => null)) as (InstagramArchivoSubido & { message?: string | string[] }) | null
    if (!res.ok || !data?.ref) {
      const msg = data?.message
      throw new PlatformApiError(res.status, Array.isArray(msg) ? msg.join('. ') : (msg ?? 'No se pudo subir la foto.'))
    }
    return data
  },
  // El video no pasa por la API (pesa demasiado): se pide una dirección firmada y el navegador lo sube directo al almacenamiento.
  igSubirVideo: async (file: File, onProgreso?: (porcentaje: number) => void): Promise<InstagramArchivoSubido> => {
    const tipo = file.type || (file.name.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4')
    const prep = await sendJSON<InstagramArchivoSubido & { subida: { url: string; token: string } }>('/platform/marketing/instagram/media/video', 'POST', { tipo, bytes: file.size })
    await new Promise<void>((resolve, reject) => {
      const form = new FormData()
      form.append('cacheControl', '3600')
      form.append('', file)
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', prep.subida.url)
      xhr.setRequestHeader('x-upsert', 'false')
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgreso?.(Math.round((e.loaded / e.total) * 100)) }
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new PlatformApiError(xhr.status, 'No se pudo subir el video. Probá de nuevo.')))
      xhr.onerror = () => reject(new PlatformApiError(0, 'Se cortó la subida del video. Revisá tu conexión y probá de nuevo.'))
      xhr.send(form)
    })
    return { ref: prep.ref, tipo: 'video', url: prep.url }
  },
  igComentarios: () => getJSONConMensaje<{ publicaciones: InstagramPublicacionComentada[]; ocultadosAutomaticamente?: number }>('/platform/marketing/instagram/comments'),
  igResponderComentario: (id: string, texto: string) => sendJSON<{ id: string }>(`/platform/marketing/instagram/comments/${id}/reply`, 'POST', { texto }),
  igOcultarComentario: (id: string, oculto: boolean) => sendJSON<{ id: string; oculto: boolean }>(`/platform/marketing/instagram/comments/${id}/hide`, 'POST', { oculto }),
  igEstadisticas: (dias: 7 | 28) => getJSONConMensaje<InstagramEstadisticas>(`/platform/marketing/instagram/insights?dias=${dias}`),
  igRendimiento: () => getJSONConMensaje<InstagramRendimiento>('/platform/marketing/instagram/insights/rendimiento'),
  tiktokContenido: () => getJSONConMensaje<TiktokContenido>('/platform/marketing/tiktok/content'),
  igDesconectar: () => sendJSON<{ connected: false }>('/platform/marketing/instagram/connection', 'DELETE'),
  igResponder: (id: string, text: string) => sendJSON<IgMensaje>(`/platform/marketing/instagram/conversations/${id}/messages`, 'POST', { text }),
  tiktokUrlDeSubida: (mimetype: string) => sendJSON<{ uploadUrl: string; publicUrl: string }>('/platform/marketing/tiktok/video-upload-url', 'POST', { mimetype }),
  tiktokEstado: () => getJSON<TiktokEstado>('/platform/marketing/tiktok'),
  tiktokConectar: () => sendJSON<{ url: string }>('/platform/marketing/tiktok/connect', 'POST'),
  tiktokCreador: () => getJSON<TiktokCreador>('/platform/marketing/tiktok/creator-info'),
  tiktokPublicaciones: () => getJSON<TiktokPublicacion[]>('/platform/marketing/tiktok/posts'),
  tiktokPublicar: (body: TiktokPublicar) => sendJSON<{ id: string; publishId: string; status: string }>('/platform/marketing/tiktok/posts', 'POST', body),
  tiktokBorrador: (videoUrl: string) => sendJSON<{ id: string; publishId: string; status: string }>('/platform/marketing/tiktok/posts/draft', 'POST', { videoUrl }),
  tiktokEstadoPublicacion: (publishId: string) => getJSON<TiktokPublicacion>(`/platform/marketing/tiktok/posts/${publishId}`),
  tiktokDesconectar: () => sendJSON<{ ok: true }>('/platform/marketing/tiktok', 'DELETE'),
  // Leads y pilotos por rubro (apps/api/src/marketing/leads). Las rutas de "mcp" quedan para Videos y Tutoriales.
  leadsListar: (filtros?: { rubro?: LeadRubro; clasificacion?: LeadClasificacion; estado?: LeadEstado; localidad?: string; q?: string }) => {
    const qs = new URLSearchParams()
    if (filtros?.rubro) qs.set('rubro', filtros.rubro)
    if (filtros?.clasificacion) qs.set('clasificacion', filtros.clasificacion)
    if (filtros?.estado) qs.set('estado', filtros.estado)
    if (filtros?.localidad) qs.set('localidad', filtros.localidad)
    if (filtros?.q) qs.set('q', filtros.q)
    const suf = qs.toString()
    return getJSONConMensaje<MarketingLeadsRespuesta>(`/platform/marketing/leads${suf ? `?${suf}` : ''}`)
  },
  leadsCrear: (body: CrearLeadInput) => sendJSON<MarketingLead>('/platform/marketing/leads', 'POST', body),
  leadsActualizar: (id: string, cambios: ActualizarLeadInput) => sendJSON<MarketingLead>(`/platform/marketing/leads/${id}`, 'PATCH', cambios),
  leadsEliminar: (id: string) => sendJSON<{ ok: true }>(`/platform/marketing/leads/${id}`, 'DELETE'),
  leadsBusquedasEstado: () => getJSONConMensaje<MarketingLeadsBusquedasEstado>('/platform/marketing/leads/busquedas'),
  leadsBuscarMas: (body: BuscarLeadsInput) => sendJSON<BuscarLeadsResultado>('/platform/marketing/leads/buscar', 'POST', body),
  mcpSolicitud: (req: string) => getJSONConMensaje<McpSolicitud>(`/platform/mcp/solicitud?req=${encodeURIComponent(req)}`),
  mcpResolver: (req: string, decision: 'aprobar' | 'cancelar') => sendJSON<{ redirect: string }>('/platform/mcp/resolver', 'POST', { req, decision }),
  mcpDesconectar: () => sendJSON<{ revocados: number }>('/platform/mcp/conexiones', 'DELETE'),
  // Cola de videos que genera el equipo con su Claude (apps/api/src/marketing/videos).
  videosCola: (tipo?: VideoTipo) => getJSONConMensaje<VideoDeCola[]>(`/platform/marketing/videos${tipo ? `?tipo=${tipo}` : ''}`),
  videoAprobar: (id: string) => sendJSON<VideoDeCola>(`/platform/marketing/videos/${id}/aprobar`, 'POST'),
  videoRechazar: (id: string) => sendJSON<VideoDeCola>(`/platform/marketing/videos/${id}/rechazar`, 'POST'),
  videoDesaprobar: (id: string) => sendJSON<VideoDeCola>(`/platform/marketing/videos/${id}/desaprobar`, 'POST'),
  videoDescarga: (id: string) => getJSONConMensaje<{ url: string; nombre: string }>(`/platform/marketing/videos/${id}/descarga`),
  videoATiktok: (id: string) => sendJSON<{ video: VideoDeCola }>(`/platform/marketing/videos/${id}/tiktok-borrador`, 'POST'),
  videoAInstagram: (id: string) => sendJSON<{ video: VideoDeCola }>(`/platform/marketing/videos/${id}/instagram-borrador`, 'POST', {}),
  // Comentarios de cualquiera del equipo sobre un video, en todas sus fases.
  videoComentarios: (id: string) => getJSONConMensaje<VideoComentario[]>(`/platform/marketing/videos/${id}/comentarios`),
  videoComentar: (id: string, texto: string) => sendJSON<VideoComentario>(`/platform/marketing/videos/${id}/comentarios`, 'POST', { texto }),
  videoBorrarComentario: (id: string, comentarioId: string) => sendJSON<{ ok: true }>(`/platform/marketing/videos/${id}/comentarios/${comentarioId}`, 'DELETE'),
  // La lista de tutoriales: qué hay y qué falta. La actualiza el Claude de cada persona; acá se mira y se corrige.
  // Con módulo, la lista y el resumen son solo de ese módulo; sin módulo, todos.
  tutorialesLista: (modulo?: ModuloTutorial) => getJSONConMensaje<TutorialesRespuesta>(`/platform/marketing/tutoriales${modulo ? `?modulo=${modulo}` : ''}`),
  tutorialActualizar: (id: string, cambios: { estado?: Exclude<TutorialEstado, 'EN_REVISION'>; asignadoA?: ResponsableTutorial | null; notas?: string }) => sendJSON<{ id: string; estado: TutorialEstado; asignadoA: ResponsableTutorial | null }>(`/platform/marketing/tutoriales/${id}`, 'PATCH', cambios),
  // ¿Tengo un Claude conectado? Decide si «Mejorar con Claude» abre Claude o pide conectarlo primero.
  mcpEstado: () => getJSONConMensaje<{ conectado: boolean }>('/platform/mcp/estado'),
  // Crea un negocio de Turnos con cortesía hasta una fecha: la entrada de los pilotos, aunque el alta esté cerrada.
  createTurnosBusiness: (input: { nombre: string; subdominio: string; rubro: string; plan: 'independiente' | 'equipo' | 'centro'; duenoNombre: string; duenoEmail: string; contrasena: string; cortesiaHasta: string; motivo: string }) =>
    sendJSON<{ business: { id: string; name: string; subdomain: string }; owner: { email: string; cuentaExistente: boolean }; cortesiaHasta: string }>('/platform/businesses/turnos', 'POST', input),
  // Crea un negocio de Alquileres (oculto de buscadores, con cortesía y con la contraseña del dueño que se elige acá).
  createAlquileresBusiness: (input: { nombre: string; subdominio: string; rubro: string; duenoNombre: string; duenoEmail: string; contrasena: string }) =>
    sendJSON<{ business: { id: string; name: string; subdomain: string }; owner: { email: string } }>('/platform/businesses/alquileres', 'POST', input),
  // El link para pagar el plan sin iniciar sesión (orbita.site/activar/…), para pasárselo al dueño por WhatsApp.
  linkDePago: (businessId: string) => getJSONConMensaje<{ link: string }>(`/platform/subscriptions/${businessId}/link-de-pago`),
  grantComp: (businessId: string, input: GrantCompInput) => sendJSON<SubscriptionRow>(`/platform/subscriptions/${businessId}/grant-comp`, 'POST', input),
  // Extender o acortar una cortesía ya cedida (hasta hoy, no antes).
  updateComp: (businessId: string, input: { currentPeriodEnd: string; grantReason?: string }) =>
    sendJSON<{ status: string; currentPeriodEnd: string; grantReason: string | null }>(`/platform/subscriptions/${businessId}/comp`, 'PUT', input),
  domains: () => getJSON<DomainsList>('/platform/domains'),
  owners: () => getJSON<OwnerRow[]>('/platform/owners'),
  subscriptions: () => getJSON<SubscriptionListRow[]>('/platform/subscriptions'),

  growthSeries: (days?: SeriesRange) => getJSON<{ series: GrowthPoint[] }>(`/platform/growth-series${days ? `?days=${days}` : ''}`),
  revenueSeries: (days?: SeriesRange) => getJSON<{ series: RevenuePoint[] }>(`/platform/revenue-series${days ? `?days=${days}` : ''}`),
  businessSeries: (id: string, days?: SeriesRange) => getJSON<{ series: BusinessSeriesPoint[] }>(`/platform/businesses/${id}/series${days ? `?days=${days}` : ''}`),
  businessProducts: (id: string) => getJSON<{ data: BusinessProductRow[] }>(`/platform/businesses/${id}/products`),
  businessReviews: (id: string) => getJSON<{ data: BusinessReviewRow[] }>(`/platform/businesses/${id}/reviews`),

  wizardFunnel: (days?: SeriesRange) => getJSON<WizardFunnel>(`/platform/wizard/funnel${days ? `?days=${days}` : ''}`),
  wizardOrigenes: (days?: SeriesRange) => getJSON<WizardOrigenes>(`/platform/wizard/origenes${days ? `?days=${days}` : ''}`),
  wizardFriction: (days?: SeriesRange) => getJSON<WizardFriction>(`/platform/wizard/friction${days ? `?days=${days}` : ''}`),
  wizardAi: (days?: SeriesRange) => getJSON<WizardAiOverview>(`/platform/wizard/ai${days ? `?days=${days}` : ''}`),
  wizardAiTopics: (days?: SeriesRange) => getJSON<WizardAiTopics>(`/platform/wizard/ai-topics${days ? `?days=${days}` : ''}`),
  wizardAiQuestions: (days?: SeriesRange) => getJSON<WizardAiQuestion[]>(`/platform/wizard/ai-questions${days ? `?days=${days}` : ''}`),

  audit: () => getJSON<AuditListado>('/platform/audit'),
  createAuditItem: (input: CreateAuditItemInput) => sendJSON<AuditItemRow>('/platform/audit/items', 'POST', input),
  updateAuditItem: (id: string, input: UpdateAuditItemInput) => sendJSON<AuditItemRow>(`/platform/audit/items/${id}`, 'PUT', input),
  removeAuditItem: (id: string) => sendJSON<{ ok: true }>(`/platform/audit/items/${id}`, 'DELETE'),

  admins: () => getJSON<AdminRow[]>('/platform/admins'),
  createAdmin: (input: UpsertAdminInput) => sendJSON<{ id: string }>('/platform/admins', 'POST', input),
  updateAdmin: (id: string, input: UpsertAdminInput) => sendJSON<{ id: string }>(`/platform/admins/${id}`, 'PUT', input),
  removeAdmin: (id: string) => sendJSON<{ ok: true }>(`/platform/admins/${id}`, 'DELETE'),
  reactivateAdmin: (id: string) => sendJSON<{ ok: true }>(`/platform/admins/${id}/reactivate`, 'POST', {}),
  // Genera una contraseña temporal y se la manda por mail al correo personal (no vuelve en la respuesta).
  resetAdminPassword: (id: string, personalEmail?: string) =>
    sendJSON<{ ok: true; enviadoA: string }>(`/platform/admins/${id}/reset-password`, 'POST', personalEmail ? { personalEmail } : {}),
  // El admin logueado cambia su propia contraseña (la temporal con la que entró, por una propia).
  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    sendJSON<{ message: string }>('/platform/me/change-password', 'POST', { currentPassword, newPassword }),

  misAvisos: () => getJSON<MisAvisos>('/platform/me/avisos'),
  /** `tipo`: uno de los suyos, o `detalle` para ver o no los montos y los mensajes. */
  elegirAviso: (tipo: string, recibe: boolean) => sendJSON<{ tipo: string; recibe: boolean }>('/platform/me/avisos', 'PUT', { tipo, recibe }),
  avisosRecibidos: () => getJSON<AvisoRecibido[]>('/platform/me/avisos/recibidos'),

  logs: (params: { adminId?: string; action?: string; businessId?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v))
    })
    const q = qs.toString()
    return getJSON<LogsList>(`/platform/logs${q ? `?${q}` : ''}`)
  },

  mailTemplates: () => getJSON<MailTemplateRow[]>('/platform/mail-templates'),
  mailPreview: (id: string) => getJSON<MailTemplatePreview>(`/platform/mail-templates/${id}/preview`),
  sendMailTest: (id: string, to: string) => sendJSON<{ sent: boolean }>(`/platform/mail-templates/${id}/send-test`, 'POST', { to }),

  discountCodes: () => getJSON<DiscountCodeRow[]>('/platform/discount-codes'),
  // Hasta qué porcentaje se puede descontar sin que el cobro caiga por debajo
  // del mínimo de Mercado Pago (el 100% queda afuera del límite: no pasa por MP).
  discountLimits: () => getJSON<DiscountLimits>('/platform/discount-codes/limits'),
  sendDiscountOffer: (id: string, input: { emails: string[]; saludo?: string }) =>
    sendJSON<EnvioDescuento>(`/platform/discount-codes/${id}/send`, 'POST', input),
  discountCode: (id: string) => getJSON<DiscountCodeDetail>(`/platform/discount-codes/${id}`),
  createDiscountCode: (input: CreateDiscountCodeInput) => sendJSON<DiscountCodeDetail>('/platform/discount-codes', 'POST', input),
  updateDiscountCode: (id: string, input: UpdateDiscountCodeInput) => sendJSON<DiscountCodeDetail>(`/platform/discount-codes/${id}`, 'PUT', input),

  // Sitio web (orbita.site). Los errores llevan el motivo del servidor: el 409 del
  // candado ("otra persona guardó…") y los 400 del documento se muestran tal cual.
  sitio: () => getJSONConMensaje<SitioEstado>('/platform/sitio'),
  sitioGuardarBorrador: (config: unknown, version: number) => sendJSON<SitioEstado>('/platform/sitio/borrador', 'PUT', { config, version }),
  sitioDescartarBorrador: (version: number) => sendJSON<SitioEstado>('/platform/sitio/borrador/descartar', 'POST', { version }),
  sitioPublicar: (config: unknown, version: number, nota?: string) => sendJSON<SitioEstado>('/platform/sitio/publicar', 'POST', { config, version, nota: nota || undefined }),
  sitioVersiones: () => getJSON<SitioVersionResumen[]>('/platform/sitio/versiones'),
  sitioVersion: (id: string) => getJSONConMensaje<SitioVersionDetalle>(`/platform/sitio/versiones/${id}`),
  sitioPlantillas: () => getJSON<SitioPlantilla[]>('/platform/sitio/plantillas'),
  sitioCrearPlantilla: (input: SitioPlantillaInput) => sendJSON<SitioPlantilla>('/platform/sitio/plantillas', 'POST', input),
  sitioEditarPlantilla: (id: string, input: SitioPlantillaInput) => sendJSON<SitioPlantilla>(`/platform/sitio/plantillas/${id}`, 'PUT', input),
  sitioBorrarPlantilla: (id: string) => sendJSON<{ ok: true }>(`/platform/sitio/plantillas/${id}`, 'DELETE'),
  sitioProgramaciones: () => getJSON<SitioProgramacion[]>('/platform/sitio/programaciones'),
  sitioCrearProgramacion: (input: SitioProgramacionInput) => sendJSON<SitioProgramacion>('/platform/sitio/programaciones', 'POST', input),
  sitioEditarProgramacion: (id: string, input: SitioProgramacionInput) => sendJSON<SitioProgramacion>(`/platform/sitio/programaciones/${id}`, 'PUT', input),
  sitioBorrarProgramacion: (id: string) => sendJSON<{ ok: true }>(`/platform/sitio/programaciones/${id}`, 'DELETE'),

  priceCampaigns: () => getJSON<PriceCampaignList>('/platform/price-campaigns'),
  updatePlanPrices: (input: PlanPricesInput) => sendJSON<PriceCampaignList>('/platform/plan-prices', 'PUT', input),
  altaModulos: () => getJSON<AltaModuloFila[]>('/platform/alta-modulos'),
  setAltaModulo: (modulo: string, activo: boolean) => sendJSON<AltaModuloFila[]>(`/platform/alta-modulos/${modulo}`, 'PUT', { activo }),
  updateTurnosPlanPrices: (input: PreciosTurnos) => sendJSON<PriceCampaignList>('/platform/turnos-plan-prices', 'PUT', input),
  // El código solo va al crear: es lo que distingue una pública de una privada
  // y no se edita.
  createPriceCampaign: (input: PriceCampaignInput & { code: string | null }) => sendJSON<PriceCampaignList>('/platform/price-campaigns', 'POST', input),
  updatePriceCampaign: (id: string, input: PriceCampaignInput) => sendJSON<PriceCampaignList>(`/platform/price-campaigns/${id}`, 'PUT', input),

  // El backend devuelve las OPEN primero y después por última actividad: lo
  // que espera respuesta nunca queda enterrado bajo lo ya contestado.
  supportRequests: (params: { status?: string; category?: string; businessId?: string; account?: 'with' | 'without'; q?: string; page?: number; limit?: number } = {}) =>
    getJSON<SupportList>(`/platform/support${toQuery(params)}`),
  supportSummary: () => getJSON<SupportSummary>('/platform/support/summary'),
  supportRequest: (id: string) => getJSON<AdminSupportDetail>(`/platform/support/${id}`),
  // Responder deja la consulta en ANSWERED y le manda el mail al negocio; no
  // hay forma de contestar "en silencio" y está bien que así sea.
  supportReply: (id: string, message: string) => sendJSON<AdminSupportDetail>(`/platform/support/${id}/reply`, 'POST', { message }),
  supportStatus: (id: string, status: 'OPEN' | 'CLOSED') => sendJSON<AdminSupportDetail>(`/platform/support/${id}/status`, 'PUT', { status }),

  orbiEstado: () => getJSON<OrbiEstadoResponse>('/platform/orbi/estado'),
  orbiRehabilitar: () => sendJSON<OrbiRehabilitarResultado>('/platform/orbi/rehabilitar', 'POST'),
  orbiMantenimiento: (motivo?: string) => sendJSON<{ ok: true; yaEstabaEnMantenimiento: boolean }>('/platform/orbi/mantenimiento', 'POST', motivo ? { motivo } : {}),
  orbiUso: (mes: string) => getJSON<OrbiUsoResumen>(`/platform/orbi/uso?mes=${mes}`),
  orbiUsoNegocio: (id: string, mes: string) => getJSON<OrbiUsoNegocio>(`/platform/orbi/uso/negocios/${id}?mes=${mes}`),
  // De a 50, del más nuevo al más viejo; `siguiente` es el `antesDe` de la próxima página (null = no hay más).
  orbiUsoTurnos: (p: { businessId: string; memberId?: string; mes: string; antesDe?: string }) =>
    getJSON<{ turnos: OrbiFichaTurno[]; siguiente: string | null }>(`/platform/orbi/uso/turnos?${new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][])}`),
  orbiAjustarCupo: (b: { businessId: string; mes: string; creditos: number; motivo: string }) => sendJSON<{ ok: true; id: string }>('/platform/orbi/uso/ajustes', 'POST', b),
  // 403 con mensaje si la lectura está apagada (ORBI_LECTURA_CONVERSACIONES). El acceso queda registrado antes de devolver el texto.
  orbiAbrirConversacion: (id: string, b: { motivo: OrbiMotivoDeLectura; detalle: string; ticket?: string }) =>
    sendJSON<OrbiConversacionAbierta>(`/platform/orbi/conversaciones/${id}/abrir`, 'POST', b),
  costsUsage: () => getJSON<CostUsageResponse>('/platform/costs/usage'),
  costsOverview: (months = 3) => getJSON<CostOverviewResponse>(`/platform/costs/overview?months=${months}`),
  costsHistory: (months = 6) => getJSON<CostHistoryResponse>(`/platform/costs/history?months=${months}`),
  costsProvider: (slug: string, month?: string) => getJSON<CostProviderDetail>(`/platform/costs/provider/${slug}${month ? `?month=${month}` : ''}`),
  costsByBusiness: (month?: string) => getJSON<CostByBusinessResponse>(`/platform/costs/by-business${month ? `?month=${month}` : ''}`),
  costsAiUsage: (month?: string) => getJSON<CostAiUsageResponse>(`/platform/costs/ai-usage${month ? `?month=${month}` : ''}`),
  costsLimits: () => getJSON<CostLimitRow[]>('/platform/costs/limits'),
  costsCreateLimit: (body: CreateCostLimitInput) => sendJSON<CostLimitRow>('/platform/costs/limits', 'POST', body),
  costsDeleteLimit: (id: string) => sendJSON<{ ok: true }>(`/platform/costs/limits/${id}`, 'DELETE'),
  costsAlerts: (month?: string) => getJSON<CostAlertRow[]>(`/platform/costs/alerts${month ? `?month=${month}` : ''}`),
  costsAckAlert: (id: string) => sendJSON<{ ok: true }>(`/platform/costs/alerts/${id}/ack`, 'POST'),
  costsSync: () => sendJSON<{ synced: string[] }>('/platform/costs/sync', 'POST'),
  costsManualSnapshot: (body: { providerSlug: string; month: string; amountUsd: number; breakdown?: Record<string, number> }) =>
    sendJSON<{ id: string }>('/platform/costs/snapshot', 'POST', body),

  correoCasillas: () => getJSON<CasillaCorreo[]>('/platform/correo/casillas'),
  crearCasillaCorreo: (input: CasillaCorreoInput) => sendJSON<CasillaCorreo>('/platform/correo/casillas', 'POST', input),
  editarCasillaCorreo: (id: string, input: CasillaCorreoInput) => sendJSON<CasillaCorreo>(`/platform/correo/casillas/${id}`, 'PUT', input),
  borrarCasillaCorreo: (id: string) => sendJSON<{ ok: true }>(`/platform/correo/casillas/${id}`, 'DELETE'),
  // multipart: sin Content-Type a mano, lo arma el navegador con su boundary.
  subirImagenFirma: async (file: File) => {
    sinSubidasEnLaDemo()
    const form = new FormData()
    form.append('file', file)
    const res = await authedFetch(`${API_BASE}/platform/correo/firma-imagen`, { method: 'POST', body: form })
    const data = (await res.json().catch(() => null)) as { url?: string; message?: string | string[] } | null
    if (!res.ok || !data?.url) {
      const msg = data?.message
      throw new PlatformApiError(res.status, Array.isArray(msg) ? msg.join('. ') : (msg ?? 'No se pudo subir la imagen.'))
    }
    return { url: data.url }
  },
  correoVistaPrevia: (input: { senderId: string; body: string }) => sendJSON<{ html: string }>('/platform/correo/vista-previa', 'POST', input),
  enviarCorreo: (input: CorreoInput) => sendJSON<{ sent: boolean; simulated: boolean; error: string | null }>('/platform/correo/enviar', 'POST', input),
  correosEnviados: () => getJSON<CorreoEnviado[]>('/platform/correo/enviados'),
  correoCupo: () => getJSON<CupoDeCorreo>('/platform/correo/cupo'),
  /** Cómo le llega a ese negocio: su dirección, y el asunto y el mensaje con sus datos completados. */
  correoANegocioVistaPrevia: (input: { senderId: string; businessId: string; subject: string; body: string }) =>
    sendJSON<{ to: string | null; subject: string; html: string }>('/platform/correo/negocios/vista-previa', 'POST', input),
  /** Hasta 10 negocios por pedido: para un grupo más grande se hacen varios seguidos (modules/superadmin/correoANegocios.ts). */
  enviarCorreoANegocios: (input: CorreoANegociosInput) => sendJSON<EnvioANegocios>('/platform/correo/negocios/enviar', 'POST', input),

  seguimiento: () => getJSON<FilaSeguimiento[]>('/platform/seguimiento'),
  seguimientoEtapas: () => getJSON<InfoDeEtapa[]>('/platform/seguimiento/etapas'),
  seguimientoMensaje: (input: SeguimientoInput) => sendJSON<MensajeSeguimiento>('/platform/seguimiento/mensaje', 'POST', input),
  enviarSeguimiento: (input: SeguimientoInput) => sendJSON<{ ok: true; numero: string }>('/platform/seguimiento/enviar', 'POST', input),
  correosRecibidos: () => getJSON<CorreoRecibido[]>('/platform/correo/recibidos'),
  correoRecibidoDetalle: (folderId: string, messageId: string) =>
    getJSON<{ html: string }>(`/platform/correo/recibidos/${encodeURIComponent(folderId)}/${encodeURIComponent(messageId)}`),
}

// Marketing → WhatsApp → Captación de tiendas.
// Superadmin → Plantillas (apps/api/src/marketing/captacion/flujo.ts).
export type UsoDePlantilla = 'sale' | 'revision' | 'rechazada' | 'sin-pedir' | 'retirada'
export interface PlantillaDelFlujo { id: string; nombre: string; titulo: string; texto: string; uso: UsoDePlantilla; enviadas: number }
export interface NodoDelFlujo {
  id: string
  tipo: 'plantilla' | 'mensaje' | 'fin'
  columna: number
  titulo: string
  detalle?: string
  texto?: string
  plantillas?: PlantillaDelFlujo[]
  opciones: string[]
}
/** Con `opcion`, sale de ese botón; sin ella, `cuando` dice qué lo dispara. */
export interface HiloDelFlujo { de: string; opcion?: string; a: string; cuando?: string }
export interface FlujoDePlantillas { id: string; titulo: string; detalle: string; nodos: NodoDelFlujo[]; hilos: HiloDelFlujo[] }

export interface CaptacionEstado {
  botListo: boolean
  activa: boolean
  porDia: number
  pausa: string | null
  mensajes: { id: string; texto: string; estado: string | null }[]
  /** El segundo mensaje, a quien no contestó. Falta mientras la API no se actualizó. */
  segundos?: { id: string; texto: string; estado: string | null }[]
  /** El de quien ya tiene página web, en lugar de los otros. Falta mientras la API no se actualizó. */
  conWeb?: { id: string; texto: string; estado: string | null }[]
  /** El cierre después de «Ver demo» o «Ver tienda real», como plantilla (solo pasadas las 24 h). Falta mientras la API no se actualizó. */
  cierres?: { id: string; texto: string; estado: string | null }[]
  lote?: { enviados: number; de: number }
  porSegunda?: number
  pie: string
  conPermiso: number
  sinPermiso: number
  proximos: { id: string; negocio: string; localidad: string; telefono: string | null; puntaje?: number }[]
  enviadosHoy: number
  totales: { enviados: number; recordatorios: number; respondieron: number; bajas: number; noLlego: number; tiendas: number; esperando: number }
}
