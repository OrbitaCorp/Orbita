import { useCallback } from 'react'
import { useRouter } from 'next/router'
import { adminPath, currentSlug } from '@/lib/tenant'
import { DescuentosListado } from './DescuentosListado'
import { DescuentosCrear } from './DescuentosCrear'
import { DescuentosDetalle } from './DescuentosDetalle'
import { DescuentosMetricas } from './DescuentosMetricas'
import { CSS_DESCUENTOS_MOVIL } from './movil'

export function DescuentosShell() {
  const router = useRouter()
  const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
  const vista = (router.query.vista as string) || ''
  const idParam = (router.query.id as string) || undefined
  // `?volver=crear`: se llegó al detalle desde el formulario de alta (la
  // tarjeta bloqueada de "Oferta relámpago" → "Ver la oferta que está
  // corriendo"). "Volver" tiene que devolver AHÍ, no al listado.
  const volverAlFormulario = router.query.volver === 'crear'

  const basePath = adminPath(negocioId, 'ventas', 'descuentos')

  const irAListado   = useCallback(() => router.push({ pathname: basePath }), [router, basePath])
  const irACrear     = useCallback(() => router.push({ pathname: basePath, query: { vista: 'crear' } }), [router, basePath])
  const irADetalle   = useCallback((id: string) => router.push({ pathname: basePath, query: { vista: 'detalle', id } }), [router, basePath])
  const irAEditar    = useCallback((id: string) => router.push({ pathname: basePath, query: { vista: 'editar', id } }), [router, basePath])
  const irAMetricas  = useCallback(() => router.push({ pathname: basePath, query: { vista: 'metricas' } }), [router, basePath])

  return (
    // `dsc-app`: estilos del celular (movil.ts). Si el detalle se abrió desde
    // el formulario, su "← Nuevo descuento" se queda: la flecha del encabezado
    // del celular llevaría a la lista, no de vuelta al formulario.
    <div className={`dsc-app${vista === 'detalle' && volverAlFormulario ? ' dsc-volver-propio' : ''}`} style={{ flex: 1, padding: 24, minHeight: 0 }}>
      <style>{CSS_DESCUENTOS_MOVIL}</style>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>

        {!vista && (
          <DescuentosListado onVerDetalle={irADetalle} onEditar={irAEditar} onVerMetricas={irAMetricas} onCrear={irACrear} />
        )}

        {vista === 'crear' && (
          <DescuentosCrear onVolver={irAListado} />
        )}

        {vista === 'editar' && idParam && (
          <DescuentosCrear id={idParam} onVolver={irAListado} />
        )}

        {vista === 'detalle' && idParam && (
          <DescuentosDetalle
            id={idParam}
            onVolver={volverAlFormulario ? () => router.back() : irAListado}
            volverA={volverAlFormulario ? 'Nuevo descuento' : 'Descuentos'}
            onEditar={() => irAEditar(idParam)}
            onVerMetricas={irAMetricas}
          />
        )}

        {vista === 'metricas' && (
          <DescuentosMetricas onVolver={irAListado} onVerDetalle={irADetalle} />
        )}

      </div>
    </div>
  )
}
