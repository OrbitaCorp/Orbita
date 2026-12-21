import Link from 'next/link'
import { useRouter } from 'next/router'
import { adminPath, currentSlug } from '@/lib/tenant'

// Solo celular: Descuentos, Cupones y Rendimiento como pestañas arriba de la
// lista (en la compu se pasa de una a otra desde el menú lateral y el botón
// "Métricas"). Los estilos (`.dsc-seg`) están en ../movil.ts: fuera del
// celular no se dibuja.

type Pestana = 'descuentos' | 'cupones' | 'rendimiento'

export function NavDescuentosMovil({ actual }: { actual: Pestana }) {
  const router = useRouter()
  const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
  const descuentos = adminPath(negocioId, 'ventas', 'descuentos')
  const items: { id: Pestana; label: string; href: { pathname: string; query?: Record<string, string> } }[] = [
    { id: 'descuentos', label: 'Descuentos', href: { pathname: descuentos } },
    { id: 'cupones', label: 'Cupones', href: { pathname: adminPath(negocioId, 'ventas', 'cupones') } },
    { id: 'rendimiento', label: 'Rendimiento', href: { pathname: descuentos, query: { vista: 'metricas' } } },
  ]
  return (
    <nav className="dsc-seg" aria-label="Descuentos y cupones">
      {items.map((it) => (
        <Link key={it.id} href={it.href} aria-current={it.id === actual ? 'page' : undefined}>
          {it.label}
        </Link>
      ))}
    </nav>
  )
}
