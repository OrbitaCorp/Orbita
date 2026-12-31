// El sitio público de un negocio real de Turnos: <slug>.orbita.site, su
// /reserva, su /mis-turnos y su /mostrador (la página del QR del local) (el enlace de cada turno, /mi-turno/<token>, va aparte: MiTurno.tsx).
// Son las mismas pantallas de la demo con los datos del negocio en vez de los
// de ejemplo, como en Alquileres (modules/alquileres/storefront/SitioReal.tsx):
//
//   la marca      nombre, logo, descripción y WhatsApp de la config de su tienda
//   dónde atiende local (con la dirección de su sucursal) o a domicilio
//   la agenda     horario, seña, servicios y agendas de la API de reservas
//   los links     los de su subdominio (useRuta, piezas.tsx)
//
// Por ahora el sitio es la página simple (portada con el botón de reservar).
// El sitio completo (equipo, galería, opiniones) todavía arma su portada con
// los datos de ejemplo del rubro: se conecta con la tarea de sacar lo que quedó
// de la demo. La foto de portada es la del rubro hasta que el dueño pueda subir
// la suya.
//
// Lo que el negocio no cargó no se muestra: en un sitio de verdad, nada se
// completa con los datos de ejemplo (IdentidadDemo.real, en tema.ts).
//
// Todo se pide desde el navegador y sin sesión: el servidor manda la página con
// el estado de carga, y el día y la hora son los de Argentina.
import { Loader } from '@/design-system/components/Loader'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/router'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { getStorefrontConfig, type StorefrontConfigResponse } from '@/lib/storefront/api'
import { rubroPorKey, type RubroTurnos } from '@/modules/turnos/datos'
import type { IdentidadDemo, Modalidad } from '@/modules/turnos/datos/negocio'
import { ahoraArgentina, indicePanel } from '@/modules/turnos/datos/origen/mapear'
import { cargarSitio, SitioApiProvider, type MembresiasDelSitio, type SitioApi } from './origenSitio'
import { guardarSiSePuede, useCuenta } from './cuenta'
import { leerPrevia, SitioRealProvider, type PreviaSitio } from './piezas'
import { CatalogoSitioProvider } from './CatalogoSitio'
import { MembresiasSitioProvider } from './MembresiasSitio'
import type { Catalogo } from '@/modules/turnos/datos/catalogo'
import MisTurnosReal from './MisTurnosReal'
import MostradorReal from './mostrador/MostradorReal'
import PaginaSimple from './PaginaSimple'
import Reserva from './Reserva'

type Tienda = Pick<StorefrontConfigResponse, 'business' | 'appearance' | 'contact'>

/** Cómo atiende: el local solo si tiene dirección (sin ella no hay a dónde ir), a domicilio si lo dijo. */
export function modalidadesDelNegocio(b: Tienda['business']): Modalidad[] {
  const m: Modalidad[] = []
  if (b.operatesPhysical && b.direccion?.trim()) m.push('local')
  if (b.operatesOnline) m.push('domicilio')
  return m.length ? m : ['local']
}

/** El rubro de la demo vestido con el negocio: su identidad (la que lee el tema) y su agenda. */
export function rubroDelSitio(base: RubroTurnos, tienda: Tienda, s: Pick<SitioApi, 'rubro' | 'semana' | 'slug'>): RubroTurnos {
  const b = tienda.business
  const modalidades = modalidadesDelNegocio(b)
  const alta: IdentidadDemo = {
    real: true,
    rubro: base.key,
    nombre: tienda.appearance?.storeName?.trim() || b.name,
    descripcion: tienda.appearance?.tagline?.trim() ?? '',
    telefono: tienda.contact?.whatsapp?.trim() ?? '',
    instagram: tienda.contact?.instagram?.trim().replace(/^@/, '') ?? '',
    slug: s.slug,
    logo: tienda.appearance?.logoUrl ?? null,
    modalidades,
    direccion: modalidades.includes('local') ? b.direccion?.trim() ?? '' : '',
    ciudad: '',
    zonas: '',
    horarios: s.semana,
    servicios: s.rubro.servicios,
    sena: s.rubro.sena,
  }
  return { ...s.rubro, alta, horarios: s.semana }
}

/**
 * El sitio con la plantilla que se está probando en Apariencia, de fábrica: los ajustes (acento,
 * letra, bordes y foto) se los pone encima la vista previa del panel (VistaPrevia.tsx).
 */
export function vestirDePrueba(rubro: RubroTurnos, previa: PreviaSitio | null): RubroTurnos {
  return previa?.probar ? { ...rubro, apariencia: { rubro: rubro.key, plantilla: previa.probar, color: '', tipo: '', radio: 0, foto: '' } } : rubro
}

/** Hoy en una Semana (0 = lunes) a partir del día de Argentina (AAAA-MM-DD). */
export function diaDeSemana(hoy: string): number {
  const [a, m, d] = hoy.split('-').map(Number)
  return indicePanel(String(new Date(Date.UTC(a, m - 1, d)).getUTCDay()))
}

/** El día y la hora de ahora en Argentina, como los leen las piezas del sitio. */
const relojDelSitio = () => {
  const { hoy, minutos } = ahoraArgentina()
  return { hoy: diaDeSemana(hoy), ahora: minutos }
}

export default function SitioReal({ slug, rubro: rubroKey, pagina }: { slug: string; rubro: string; pagina: 'inicio' | 'reserva' | 'mis-turnos' | 'mostrador' }) {
  const [carga, setCarga] = useState<RubroTurnos | null>(null)
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null)
  const [membresias, setMembresias] = useState<MembresiasDelSitio | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  // "Abierto ahora" se pone al día solo. Se dibuja recién con los datos cargados: el servidor no lo usa.
  const [reloj, setReloj] = useState(relojDelSitio)
  useEffect(() => {
    const x = window.setInterval(() => setReloj(relojDelSitio()), 60_000)
    return () => window.clearInterval(x)
  }, [])
  // Con sesión, el turno que se reserva queda en la cuenta (ver cuenta.ts).
  // Y la reserva arranca con su nombre y su email.
  const cuenta = useCuenta(slug)
  const conCuenta = !!cuenta
  const nombreCuenta = cuenta?.nombreCompleto ?? ''
  const emailCuenta = cuenta?.email ?? null
  const { query } = useRouter()
  const previa = useMemo(() => leerPrevia(query), [query])
  const contexto = useMemo(
    () => ({
      slug, ...reloj, previa,
      ...(conCuenta ? { guardarTurno: (token: string) => guardarSiSePuede(slug, token), cliente: { nombre: nombreCuenta, email: emailCuenta } } : {}),
    }),
    [slug, reloj, previa, conCuenta, nombreCuenta, emailCuenta],
  )
  const vestido = useMemo(() => (carga ? vestirDePrueba(carga, previa) : null), [carga, previa])

  useEffect(() => {
    let vigente = true
    const base = rubroPorKey(rubroKey)
    Promise.all([getStorefrontConfig(slug), cargarSitio(slug, base)]).then(
      ([tienda, s]) => { if (vigente) { setCarga(rubroDelSitio(base, tienda, s)); setCatalogo(s.catalogo); setMembresias(s.membresias); setError(null) } },
      e => { if (vigente) setError(e instanceof Error && e.message ? e.message : 'No pudimos cargar el sitio. Probá de nuevo en un rato.') },
    )
    return () => { vigente = false }
  }, [slug, rubroKey, vuelta])

  if (error && !carga) {
    return (
      <Marco>
        <h1 className="rv-h1" style={{ fontSize: 24 }}>No se pueden pedir turnos en este momento</h1>
        <p className="rv-bajada" role="alert" style={{ margin: '10px auto 0' }}>{error}</p>
        <button type="button" className="rv-btn rv-btn--primario" style={{ marginTop: 18 }} onClick={() => { setError(null); setVuelta(v => v + 1) }}>Probar de nuevo</button>
      </Marco>
    )
  }

  if (!vestido) return <Marco><div role="status" aria-label="Cargando"><Loader /></div></Marco>

  return (
    <SitioRealProvider value={contexto}>
      <SitioApiProvider slug={slug}>
        <CatalogoSitioProvider catalogo={catalogo}>
          <MembresiasSitioProvider value={membresias}>
            {pagina === 'reserva' ? <Reserva rubro={vestido} />
              : pagina === 'mis-turnos' ? <MisTurnosReal slug={slug} rubro={vestido} />
                : pagina === 'mostrador' ? <MostradorReal slug={slug} rubro={vestido} />
                  : <PaginaSimple rubro={vestido} />}
          </MembresiasSitioProvider>
        </CatalogoSitioProvider>
      </SitioApiProvider>
    </SitioRealProvider>
  )
}

/** La página en blanco del sitio, para la carga y los avisos: sin datos del negocio. */
function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="rv" style={{ minHeight: '100vh', background: 'var(--color-bg, #fff)' }}>
      <EstiloReservas />
      <main style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: '0 16px' }}>
        <div>{children}</div>
      </main>
    </div>
  )
}
