// MUESTRA INTERNA — las pantallas del panel de Traslados con datos inventados y sin base (en producción, solo superadmin).
// Lo que se guarda se ve en «Así queda la página» y se pierde al recargar.
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { SoloEquipo } from '@/modules/alquileres/demo/SoloEquipo'
import { TurismoHome } from '@/modules/turismo/storefront/TurismoHome'
import { DestinoPagina } from '@/modules/turismo/storefront/DestinoPagina'
import { BlogPagina } from '@/modules/turismo/storefront/BlogPagina'
import { NotaPagina } from '@/modules/turismo/storefront/NotaPagina'
import { leerFlotaTurismo, obtenerPlantillaTurismo } from '@/modules/turismo/tipos'
import { NEGOCIO_DEMO, NUMERO_DEMO, TESTIMONIOS_DEMO } from '@/modules/turismo/demo'
import { ConversionGoogle } from '@/modules/turismo/panel/ConversionGoogle'
import { ResultadosContacto } from '@/modules/turismo/panel/ResultadosContacto'
import { paginaDemo, simularApi } from '@/modules/turismo/demoPanel'

const PANTALLAS = {
  Resultados,
  Destinos: dynamic(() => import('@/modules/turismo/panel/TurismoDestinos'), { ssr: false }),
  Vehículos: dynamic(() => import('@/modules/turismo/panel/TurismoVehiculos'), { ssr: false }),
  Blog: dynamic(() => import('@/modules/turismo/panel/TurismoBlog'), { ssr: false }),
  'Google Ads': dynamic(() => import('@/modules/turismo/panel/TurismoGoogleAds'), { ssr: false }),
  'Mi Página': dynamic(() => import('@/modules/turismo/panel/TurismoMiPagina'), { ssr: false }),
  'Así queda la página': PaginaActual,
}
type Pantalla = keyof typeof PANTALLAS

function Resultados() {
  return (
    <div style={{ maxWidth: 1080, margin: '0 auto' }}>
      <ResultadosContacto />
      <ConversionGoogle />
    </div>
  )
}

function PaginaActual() {
  // Cada página se abre con #ver-<id> o #blog-<nota>: no se recarga y se ve lo que se acaba de guardar.
  const ancla = useRouter().asPath.split('#')[1] ?? ''
  const abierto = ancla.startsWith('ver-') ? ancla.slice(4) : ''
  const { config, destinos, notas } = paginaDemo()
  const plantilla = obtenerPlantillaTurismo(config.appearance?.homeTemplate)
  const destino = destinos.find((d) => d.id === abierto)
  const nota = notas.find((n) => ancla === `blog-${n.slug}`)
  const suDestino = destinos.find((d) => d.id === nota?.productId)
  const hrefBlog = (n?: { slug: string }) => `#blog-${n?.slug ?? ''}`
  const marca = { nombreNegocio: NEGOCIO_DEMO, logoUrl: null, numero: NUMERO_DEMO }
  useEffect(() => { window.scrollTo(0, 0) }, [ancla])

  return (
    <>
      {nota ? (
        <NotaPagina
          tema={plantilla} marca={marca} nota={nota} otras={notas.filter((n) => n.slug !== nota.slug)} hrefInicio="#ver-" hrefNota={hrefBlog}
          destino={suDestino ? { nombre: suDestino.nombre, precio: suDestino.precio, foto: suDestino.fotos[0] ?? null, direccion: suDestino.id } : null}
          hrefDestino={suDestino ? `#ver-${suDestino.id}` : null}
        />
      ) : ancla === 'blog-' ? (
        <BlogPagina tema={plantilla} marca={marca} notas={notas} hrefInicio="#ver-" hrefNota={hrefBlog} />
      ) : destino ? (
        <DestinoPagina
          key={destino.id} tema={plantilla} nombreNegocio={NEGOCIO_DEMO} numero={NUMERO_DEMO} destino={destino}
          flota={leerFlotaTurismo(config)} testimonios={TESTIMONIOS_DEMO} hrefInicio="#ver-"
          notas={notas.filter((n) => n.productId === destino.id).map((n) => ({ ...n, href: hrefBlog(n) }))}
          otros={destinos.filter((d) => d.id !== destino.id).map((d) => ({ id: d.id, nombre: d.nombre, precio: d.precio, foto: d.fotos[0] ?? null, href: `#ver-${d.id}` }))}
        />
      ) : (
        <TurismoHome
          slug="demo" config={config} categorias={[]} plantillaOverride={plantilla.id} testimoniosIniciales={TESTIMONIOS_DEMO}
          hrefDestino={(d) => `#ver-${d.id}`} notas={notas} hrefBlog={hrefBlog}
          destinos={destinos.map((d) => ({ id: d.id, nombre: d.nombre, cat: '', precio: d.precio, precioAnt: null, badge: null, hue: 145, stock: true, byOrder: true, imgUrl: d.fotos[0] }))}
        />
      )}
    </>
  )
}

export default function PanelDemo() {
  const [tocada, setPantalla] = useState<Pantalla | null>(null)
  // ?pantalla=Google Ads abre directo en esa.
  const pedida = String(useRouter().query.pantalla ?? '')
  const pantalla = tocada ?? (Object.hasOwn(PANTALLAS, pedida) ? (pedida as Pantalla) : 'Destinos')
  const [lista, setLista] = useState(false)
  useEffect(() => {
    const restaurar = simularApi()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- las pantallas piden datos al montar: recién con la API simulada puesta
    setLista(true)
    return restaurar
  }, [])
  const Pantalla = PANTALLAS[pantalla]

  return (
    <SoloEquipo>
      <div style={{ minHeight: '100vh', background: 'var(--color-bg)', color: 'var(--color-text)' }}>
        <nav aria-label="Pantallas de la muestra" style={{ display: 'flex', gap: 4, overflowX: 'auto', padding: '8px 12px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
          {(Object.keys(PANTALLAS) as Pantalla[]).map((p) => (
            <button key={p} type="button" aria-current={p === pantalla ? 'page' : undefined} onClick={() => setPantalla(p)}
              style={{ flexShrink: 0, minHeight: 44, padding: '0 14px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 14.5, fontWeight: 600, background: p === pantalla ? 'var(--color-primary-bg)' : 'transparent', color: p === pantalla ? 'var(--chip-primary-fg)' : 'var(--color-text)' }}>
              {p}
            </button>
          ))}
        </nav>
        {lista && (pantalla === 'Así queda la página' ? <Pantalla /> : <div style={{ padding: 16 }}><Pantalla /></div>)}
      </div>
    </SoloEquipo>
  )
}
