// Resuelve qué componente mostrar en el panel admin a partir de moduloPadre/
// seccion (de la URL). Sirve para las dos formas de ruta que puede tomar el
// panel — '/admin/{negocioId}/{moduloPadre}/{seccion}' (legacy/apex) y
// '/admin/{moduloPadre}/{seccion}' (subdominio, ver lib/tenant.ts#adminPath)
// — porque ninguna de las dos necesita negocioId acá: el negocio ya lo
// resuelve la sesión (AdminLayout → RequireAuth), no esta pantalla.
//
// Route file única (pages/admin/[...slug].tsx, catch-all) en vez de dos
// carpetas dinámicas hermanas bajo /admin — Next.js no permite dos nombres
// de segmento distintos ([moduloPadre] y [negocioId]) al mismo nivel del
// árbol de páginas ("You cannot use different slug names for the same
// dynamic path"), aunque las rutas resultantes tengan profundidad distinta.
// Con el catch-all, moduloPadre/seccion son siempre los ÚLTIMOS dos
// segmentos del array — sea que venga un negocioId adelante (legacy) o no
// (subdominio) — sin duplicar el archivo ni el componente.

import { useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import AdminLayout from '@/layouts/AdminLayout'
import type { ComponentType } from 'react'
import type { SeccionDelPanel } from '@/modules/ventas/panel/secciones'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/design-system/components/Button'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVidriera, soloConCheckout } from '@/modules/ventas/panel/vidriera'
import { esRubroTurismo } from '@/modules/turismo/tipos'

// componentMap: tabla de lookup moduloPadre → seccion → componente.
// Las claves de `ventas` son exactamente SECCIONES_DEL_PANEL (secciones.ts): el
// tipo hace que agregar o sacar una sección sin tocar esa lista no compile, y
// esa lista es la que copia la API para que Orbi arme links que existen.
const componentMap: Record<string, Record<SeccionDelPanel, ComponentType>> = {
    ventas: {
        dashboard: dynamic(() => import('@/modules/ventas/panel/reportes/Dashboard'), { ssr: false }),
        pedidos:        dynamic(() => import('@/modules/ventas/panel/pedidos/PedidoLista'), { ssr: false }),
        catalogo:       dynamic(() => import('@/modules/ventas/panel/catalogo/ProductoLista'), { ssr: false }),
        categorias:     dynamic(() => import('@/modules/ventas/panel/catalogo/Categorias'), { ssr: false }),
        clientes:       dynamic(() => import('@/modules/ventas/panel/clientes/ClienteLista'), { ssr: false }),
        reportes:       dynamic(() => import('@/modules/ventas/panel/reportes/ReporteVentas'), { ssr: false }),
        configuracion:  dynamic(() => import('@/modules/ventas/panel/configuracion/ConfigGeneral'), { ssr: false }),
        descuentos:     dynamic(() => import('@/modules/ventas/panel/descuentos/DescuentosShell').then(m => ({ default: m.DescuentosShell })), { ssr: false }),
        cupones:        dynamic(() => import('@/modules/ventas/panel/descuentos/CuponesShell').then(m => ({ default: m.CuponesShell })), { ssr: false }),
        mensajes:       dynamic(() => import('@/modules/ventas/panel/mensajes/Bandeja').then(m => ({ default: m.MensajesHub })), { ssr: false }),
        difusion:       dynamic(() => import('@/modules/ventas/panel/difusion/Difusion'), { ssr: false }),
        perfil:         dynamic(() => import('@/modules/ventas/panel/perfil/MiPerfil'), { ssr: false }),
        avanzado:       dynamic(() => import('@/modules/ventas/panel/avanzado/Avanzado'), { ssr: false }),
        manual:         dynamic(() => import('@/modules/ventas/panel/manual/Manual'), { ssr: false }),
        testimonios:    dynamic(() => import('@/modules/turismo/panel/TurismoTestimonios'), { ssr: false }),
        vehiculos:      dynamic(() => import('@/modules/turismo/panel/TurismoVehiculos'), { ssr: false }),
        blog:           dynamic(() => import('@/modules/turismo/panel/TurismoBlog'), { ssr: false }),
        'google-ads':   dynamic(() => import('@/modules/turismo/panel/TurismoGoogleAds'), { ssr: false }),
        facturacion:    dynamic(() => import('@/modules/ventas/panel/facturacion/Facturacion'), { ssr: false }),
    },
}

const TurismoDashboard = dynamic(() => import('@/modules/turismo/panel/TurismoDashboard'), { ssr: false })
const TurismoDestinos = dynamic(() => import('@/modules/turismo/panel/TurismoDestinos'), { ssr: false })
const TurismoMiPagina = dynamic(() => import('@/modules/turismo/panel/TurismoMiPagina'), { ssr: false })
const TurismoConfiguracion = dynamic(() => import('@/modules/turismo/panel/TurismoConfiguracion'), { ssr: false })

const SECCIONES_BLOQUEADAS_TURISMO = new Set([
    'pedidos', 'clientes', 'reportes', 'descuentos', 'cupones', 'difusion', 'avanzado',
])
const VISTAS_CONFIG_BLOQUEADAS_TURISMO = new Set([
    'envios', 'pagos', 'postventa', 'notificaciones', 'actividad', 'equipo', 'peligro',
])

function TurismoGuard({ seccion, vista, children }: { seccion: string; vista: string; children: React.ReactNode }) {
  const router = useRouter()
  const { user } = useAuth()
  const esTurismo = user?.type === 'member' && esRubroTurismo(user.business.industry)
  const negocioId = currentSlug() ?? (user?.type === 'member' ? user.business.subdomain : '')

  const seccionBloqueada = esTurismo && SECCIONES_BLOQUEADAS_TURISMO.has(seccion)
  const vistaBloqueada = esTurismo && seccion === 'configuracion' && VISTAS_CONFIG_BLOQUEADAS_TURISMO.has(vista)

  useEffect(() => {
    if (!esTurismo || !negocioId) return
    if (seccionBloqueada) {
      router.replace(adminPath(negocioId, 'ventas', 'dashboard'))
    } else if (vistaBloqueada) {
      router.replace(adminPath(negocioId, 'ventas', 'configuracion'))
    }
  }, [esTurismo, negocioId, seccionBloqueada, vistaBloqueada, router])

  if (seccionBloqueada || vistaBloqueada) return null

  if (esTurismo) {
    if (seccion === 'dashboard') return <TurismoDashboard />
    if (seccion === 'catalogo') return <TurismoDestinos />
    if (seccion === 'configuracion' && vista === 'apariencia') return <TurismoMiPagina />
    if (seccion === 'configuracion' && (!vista || vista === 'general' || vista === 'negocio' || vista === 'contacto' || vista === 'redes')) {
      return <TurismoConfiguracion />
    }
  }

  return <>{children}</>
}

// La página de Orbi (fase 3) va aparte de componentMap a propósito: esa lista
// es la que copia la API para que navigateTo arme links, y Orbi no tiene por
// qué ofrecer "ir a Orbi" desde Orbi.
const OrbiPagina = dynamic(() => import('@/modules/orbi/vistas/OrbiPagina'), { ssr: false })
// "Más", la quinta pestaña del panel en el celular: va aparte por lo mismo que
// Orbi (no es una pantalla a la que Orbi tenga que llevar).
const MasPagina = dynamic(() => import('@/modules/ventas/panel/mas/Mas'), { ssr: false })

// Se entró por la URL (un link viejo, un favorito) a una pantalla que la
// vidriera no usa: el menú ya no la muestra (vidriera.ts).
function SoloConCheckout({ negocioId }: { negocioId: string }) {
  const router = useRouter()
  return (
    <div style={{ maxWidth: 460, margin: '64px auto', padding: '0 16px' }}>
      <h1 style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>
        Esto es para tiendas con checkout
      </h1>
      <p style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--color-muted)', margin: '8px 0 20px' }}>
        Tu tienda es una vidriera digital: los clientes ven el catálogo y te escriben por WhatsApp para comprar.
        Si querés que paguen en la tienda, cambiala a checkout en Configuración → Zona peligrosa.
      </p>
      <Button variant="secondary" onClick={() => router.push(`${adminPath(negocioId, 'ventas', 'configuracion')}?vista=peligro`)}>
        Ir a Zona peligrosa
      </Button>
    </div>
  )
}

export default function AdminSeccionShell() {
  const { user } = useAuth()
  const { slug, vista } = useRouter().query
  const partes = Array.isArray(slug) ? slug : []
  // Últimos dos segmentos siempre — con negocioId adelante (legacy) o sin él
  // (subdominio), moduloPadre/seccion quedan en la misma posición relativa.
  const seccion = partes[partes.length - 1]
  const moduloPadre = partes[partes.length - 2]
  const Componente = moduloPadre === 'ventas' && seccion === 'orbi'
    ? OrbiPagina
    : moduloPadre === 'ventas' && seccion === 'mas'
    ? MasPagina
    : componentMap[moduloPadre as string]?.[seccion as SeccionDelPanel]

  if (!Componente) return <div>Página no encontrada</div>

  const vistaStr = typeof vista === 'string' ? vista : ''

  // La flota, el blog y los anuncios son solo de Traslados: en una tienda no hay dónde mostrarlos.
  if ((seccion === 'vehiculos' || seccion === 'blog' || seccion === 'google-ads') && user?.type === 'member' && !esRubroTurismo(user.business.industry)) return <div>Página no encontrada</div>

  if (user?.type === 'member' && !esRubroTurismo(user.business.industry) && esVidriera(user.business?.mode)
    && soloConCheckout(seccion, vistaStr || null)) {
    return (
      <AdminLayout>
        <SoloConCheckout negocioId={user.business.id} />
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <TurismoGuard seccion={seccion} vista={vistaStr}>
        <Componente />
      </TurismoGuard>
    </AdminLayout>
  )
}
