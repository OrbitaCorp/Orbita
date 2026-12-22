// El sitio público de un gimnasio real: <slug>.orbita.site y su /reserva. La
// portada (HomeReal) y la reserva (ReservaReal) con los datos de la API
// pública, sin sesión, y con los links del negocio (rutas.ts).
//
// Todo se pide desde el navegador: el servidor manda la página con el estado
// de carga. El día y la hora son los de verdad (la demo usa un día fijo) y
// salen del reloj del módulo (datos/reloj.ts): en el servidor no hay hora, así
// que nada se dibuja hasta estar en el navegador.
//
// Los lugares se vuelven a pedir cuando cambian por algo que pasó acá (una
// reserva, una clase que se completó): solo la grilla, un pedido. No hay
// refresco automático: el sitio no tiene sesión y sus pedidos se cuentan por IP.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/router'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { useModoSitio } from '@/design-system/reservas/modoSitio'
import { apiDelSitio, cargaReciente, cargarSitio, guardarCarga, mensajeParaElVisitante, releerDias, type CargaSitio } from '../datos/origen/sitio'
import { RelojProvider, useRelojReal } from '../datos/reloj'
import HomeReal from './HomeReal'
import ReservaReal from './ReservaReal'
import { CSS_SITIO } from './Sitio'
import { SitioProvider, miClaseDelNegocio, rutaDelNegocio } from './rutas'
import { storefrontBase } from '@/lib/tenant'

interface P {
  slug: string
  pagina: 'inicio' | 'reserva'
}

export default function SitioReal({ slug, pagina }: P) {
  const router = useRouter()
  // null en el servidor y en el primer pintado: recién en el navegador hay día y hora.
  const foto = useRelojReal()
  const hoy = foto?.reloj.hoy ?? null
  const api = useMemo(() => apiDelSitio(slug), [slug])
  const [leida, setCarga] = useState<CargaSitio | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  // Si se cargó hace un rato (de la portada a Reservar y vuelta), se dibuja con eso en el acto, sin pasar por
  // "Cargando…", mientras se vuelven a pedir los lugares.
  const carga = leida ?? (hoy && vuelta === 0 ? cargaReciente(slug, hoy) : null)

  // Todo de nuevo al entrar, al reintentar y cuando cambia el día (la grilla arranca en hoy). Con la carga de hace
  // un rato, solo los lugares (un pedido).
  useEffect(() => {
    if (!hoy) return
    let vigente = true
    const reciente = vuelta === 0 ? cargaReciente(slug, hoy) : null
    const pedido = reciente ? releerDias(api, reciente, hoy).catch(() => reciente) : cargarSitio(api, slug, hoy)
    pedido.then(
      c => { if (vigente) { setCarga(c); setError(null); guardarCarga(slug, hoy, c) } },
      e => { if (vigente) setError(mensajeParaElVisitante(e)) },
    )
    return () => { vigente = false }
  }, [api, slug, hoy, vuelta])

  const reintentar = useCallback(() => { setError(null); setVuelta(v => v + 1) }, [])

  // Solo los lugares: si no se pudo, queda lo que había (el próximo pedido lo dice).
  const releer = useCallback(() => {
    if (!carga || !hoy) return
    void releerDias(api, carga, hoy).then(c => { setCarga(c); guardarCarga(slug, hoy, c) }, () => {})
  }, [api, carga, hoy, slug])

  // En el navegador (el servidor no dibuja links: solo "Cargando…"): en el subdominio, sin /tienda/<slug>.
  const contexto = useMemo(() => {
    const base = storefrontBase(slug) || ''
    return { real: true, ruta: rutaDelNegocio(slug, base), miClase: miClaseDelNegocio(slug, base) }
  }, [slug])

  // "Tus datos" entra al historial del navegador: el gesto de volver del celular (o la flecha) vuelve a elegir la
  // clase en vez de salir del sitio con lo que se había cargado. La URL queda como se ve (en el subdominio, sin
  // /tienda/<slug>): se arma desde asPath.
  const conPaso = useCallback((paso: 'datos' | null, como: 'push' | 'replace') => {
    const [ruta, qs = ''] = router.asPath.split('#')[0].split('?')
    const q = new URLSearchParams(qs)
    if (paso) q.set('paso', paso)
    else q.delete('paso')
    const s = q.toString()
    const query = { ...router.query }
    if (paso) query.paso = paso
    else delete query.paso
    void router[como]({ pathname: router.pathname, query }, `${ruta}${s ? `?${s}` : ''}`, { shallow: true, scroll: false })
  }, [router])
  const historial = useMemo(() => ({
    alEntrarADatos: () => conPaso('datos', 'push'),
    volver: () => router.back(),
    sacarPaso: () => conPaso(null, 'replace'),
  }), [conPaso, router])

  if (error && !carga) {
    return (
      <Marco>
        <h1 className="rv-h1" style={{ fontSize: 24 }}>No se puede reservar en este momento</h1>
        <p className="rv-bajada" role="alert" style={{ margin: '10px auto 0' }}>{error}</p>
        <button type="button" className="rv-btn rv-btn--primario" style={{ marginTop: 18 }} onClick={reintentar}>Probar de nuevo</button>
      </Marco>
    )
  }

  if (!carga || !foto) return <Marco><p role="status" aria-live="polite" style={{ margin: 0, color: 'var(--color-muted)' }}>Cargando…</p></Marco>

  // Un negocio que todavía no cargó ninguna clase no tiene qué mostrar.
  if (carga.negocio.clases.length === 0) {
    return (
      <Marco>
        <h1 className="rv-h1" style={{ fontSize: 24 }}>{carga.negocio.nombre}</h1>
        <p className="rv-bajada" style={{ margin: '10px auto 0' }}>Todavía no hay clases publicadas para reservar. Volvé a pasar en unos días.</p>
      </Marco>
    )
  }

  return (
    <SitioProvider valor={contexto}>
      <RelojProvider reloj={foto.reloj}>
        {pagina === 'reserva'
          ? <ReservaReal carga={carga} api={api} query={router.query} ahoraMs={foto.ms} onCambio={releer} historial={historial} />
          : <HomeReal carga={carga} />}
      </RelojProvider>
    </SitioProvider>
  )
}

/** La página en blanco del sitio, para la carga y los avisos: mismos colores, sin datos del negocio. */
export function Marco({ children }: { children: ReactNode }) {
  const oscuro = useModoSitio('gimnasio', false)
  return (
    <div className="rv gis" data-real data-oscuro={oscuro || undefined}>
      <EstiloReservas />
      <style>{CSS_SITIO}</style>
      <main className="gis-cont" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>{children}</div>
      </main>
    </div>
  )
}
