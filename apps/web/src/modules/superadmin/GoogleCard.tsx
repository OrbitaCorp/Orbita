import { useState } from 'react'
import { platformApi, PlatformApiError, type GoogleResumen, type GoogleSincronizacion } from '@/lib/platform/api'
import { Card, Chip, Empty, Loader, Renglon, Table, btnGhostSm, date, useFetch } from './ui'

// "Cómo te ve Google" de una tienda (orbita.site/superadmin/negocios/:id): lo que
// Search Console sabe de ella y el botón para verificar su dominio y enviarle el
// sitemap ahora, sin esperar a la corrida de la noche. El detalle de qué hace cada
// cosa está en apps/api/src/search-console/search-console.service.ts.

const VEREDICTOS: Record<string, string> = {
  PASS: 'La portada está en el índice de Google',
  PARTIAL: 'Google la tiene indexada con observaciones',
  NEUTRAL: 'Google la conoce, pero decidió no indexarla',
  FAIL: 'Google no la indexó',
  VERDICT_UNSPECIFIED: 'Google todavía no tiene datos de la portada',
}

const entero = (n: number) => n.toLocaleString('es-AR')
const porcentaje = (n: number) => `${(n * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`
const posicion = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 1 })

/** Lo que devolvió "Enviar a Google", en una línea por cosa, para que se vea qué pasó. */
function lineasDeSincronizacion(r: GoogleSincronizacion): string[] {
  if (!r.configurado) return ['Search Console no está configurado en este entorno.']
  const lineas = r.dominios.map((d) => {
    if (d.estado === 'verificado') return `${d.domain}: verificado en Google y sitemap enviado.`
    if (d.estado === 'pendiente') return `${d.domain}: pendiente. ${d.mensaje ?? ''}`.trim()
    return `${d.domain}: ${d.estado === 'inactivo' ? 'todavía no está activo.' : 'Search Console no está configurado.'}`
  })
  if (r.subdominio) lineas.push(r.subdominio.ok ? 'Sitemap del subdominio enviado a Google.' : `Sitemap del subdominio: ${r.subdominio.mensaje ?? 'no se pudo enviar.'}`)
  return lineas
}

export function GoogleCard({ businessId }: { businessId: string }) {
  const [recarga, setRecarga] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<string[] | null>(null)
  const { data: g, error, loading } = useFetch(() => platformApi.businessSearchConsole(businessId), [businessId, recarga])

  const enviar = async () => {
    setEnviando(true)
    setResultado(null)
    try {
      setResultado(lineasDeSincronizacion(await platformApi.syncBusinessSearchConsole(businessId)))
    } catch (e) {
      // Un 403 no se arregla probando de nuevo, y trae el motivo escrito para leerlo (en la demostración: que ahí no
      // se puede cambiar nada): se muestra tal cual.
      setResultado([e instanceof PlatformApiError && e.status === 403 ? e.message : 'No se pudo enviar a Google. Probá de nuevo en un rato.'])
    } finally {
      setEnviando(false)
      setRecarga((k) => k + 1)
    }
  }

  return (
    <Card
      title="Cómo te ve Google"
      subtitle="Search Console, últimos 28 días"
      action={g?.configurado ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          {loading && !enviando && <span className="sa-hora">Actualizando…</span>}
          <button onClick={enviar} disabled={enviando} className="ds-hover" style={{ ...btnGhostSm, opacity: enviando ? 0.6 : 1 }}>
            {enviando ? 'Enviando…' : 'Enviar a Google'}
          </button>
        </span>
      ) : undefined}
    >
      {loading && !g ? <Loader /> : error || !g ? <Empty text="No se pudo consultar Search Console." /> : (
        // Mientras recarga después de enviar, los datos que se ven son los de antes: se atenúan para no
        // mostrar un "Sin verificar" viejo al lado de un "verificado" nuevo.
        <div style={{ opacity: loading ? 0.45 : 1, transition: 'opacity 0.2s' }}>
          <Contenido g={g} resultado={resultado} />
        </div>
      )}
    </Card>
  )
}

function Contenido({ g, resultado }: { g: GoogleResumen; resultado: string[] | null }) {
  if (!g.configurado) return <Empty text="Search Console no está configurado en este entorno." />

  const pagina = (url: string) => (g.origen ? url.replace(g.origen, '') : url) || '/'
  return (
    <div className="cl-google">
      {resultado && (
        <div role="status" className="sa-aviso"><span>{resultado.map((l, i) => <span key={i} style={{ display: 'block' }}>{l}</span>)}</span></div>
      )}

      <div className="cl-google-datos">
        <div className="sa-renglones">
          {g.dominioPropio ? (
            <Linea
              etiqueta="Dominio propio"
              valor={g.dominioPropio.domain}
              chip={<Chip text={g.dominioPropio.estado === 'VERIFICADO' ? 'Verificado' : 'Sin verificar'} tone={g.dominioPropio.estado === 'VERIFICADO' ? 'green' : 'amber'} dot />}
              nota={g.dominioPropio.estado === 'VERIFICADO'
                ? (g.dominioPropio.sitemapEnviadoAt ? `Sitemap enviado el ${date(g.dominioPropio.sitemapEnviadoAt)}` : 'Sitemap sin enviar')
                : (g.dominioPropio.error ?? 'Esperando que la portada muestre la etiqueta de verificación')}
            />
          ) : (
            <Linea
              etiqueta="Subdominio"
              valor={g.origen?.replace('https://', '') ?? '—'}
              chip={<Chip text={g.sitemapSubdominioAt ? 'Sitemap enviado' : 'Sitemap sin enviar'} tone={g.sitemapSubdominioAt ? 'green' : 'gray'} dot />}
              nota={g.sitemapSubdominioAt ? `El ${date(g.sitemapSubdominioAt)}` : 'Se envía solo cuando la tienda está publicada y tiene productos'}
            />
          )}
          {g.inicio && (
            <Linea
              etiqueta="Portada"
              valor={VEREDICTOS[g.inicio.veredicto ?? 'VERDICT_UNSPECIFIED'] ?? g.inicio.estado ?? '—'}
              nota={[g.inicio.estado, g.inicio.ultimoRastreo ? `último rastreo ${date(g.inicio.ultimoRastreo)}` : null].filter(Boolean).join(' · ') || undefined}
            />
          )}
        </div>

        {g.aviso && <p className="sa-nota">{g.aviso}</p>}

        {g.rendimiento && g.periodo && (
          <div>
            <div className="cl-manda" data-chica="">
              <span>Clics desde Google</span>
              <strong>{entero(g.rendimiento.clics)}</strong>
            </div>
            <dl className="sa-datos">
              <div><dt>Veces que apareció</dt><dd>{entero(g.rendimiento.impresiones)}</dd></div>
              <div><dt>Clics sobre apariciones</dt><dd>{porcentaje(g.rendimiento.ctr)}</dd></div>
              <div><dt>Posición media</dt><dd>{posicion(g.rendimiento.posicion)}</dd></div>
            </dl>
            <p className="sa-nota sa-separada">
              Del {date(g.periodo.desde)} al {date(g.periodo.hasta)}. Google publica los datos con 2 o 3 días de demora, y una tienda nueva puede tardar semanas en recibir clics.
            </p>
          </div>
        )}

        {g.errores.length > 0 && (
          <div className="sa-nota sa-columna" style={{ gap: 4 }}>
            {g.errores.map((e, i) => <span key={i}>{e}</span>)}
          </div>
        )}
      </div>

      {g.consultas.length > 0 && (
        <div className="cl-google-lista">
          <h3 className="sa-solo-celu">Búsquedas</h3>
          <Table
            head={['Búsqueda', 'Clics', 'Apariciones', 'Posición']}
            alignRight={[1, 2, 3]}
            rows={g.consultas.map((c) => ({
              key: c.consulta,
              movil: { titulo: c.consulta, detalle: `${entero(c.impresiones)} apariciones · posición ${posicion(c.posicion)}`, derecha: `${entero(c.clics)} clics` },
              cells: [<b key="b" className="sa-fuerte">{c.consulta}</b>, <span key="c" className="sa-numero">{entero(c.clics)}</span>, entero(c.impresiones), posicion(c.posicion)],
            }))}
          />
        </div>
      )}
      {g.paginas.length > 0 && (
        <div className="cl-google-lista">
          <h3 className="sa-solo-celu">Páginas</h3>
          <Table
            head={['Página', 'Clics', 'Apariciones']}
            alignRight={[1, 2]}
            rows={g.paginas.map((p) => ({
              key: p.url,
              movil: { titulo: pagina(p.url), detalle: `${entero(p.impresiones)} apariciones`, derecha: `${entero(p.clics)} clics` },
              cells: [<b key="u" className="sa-fuerte">{pagina(p.url)}</b>, <span key="c" className="sa-numero">{entero(p.clics)}</span>, entero(p.impresiones)],
            }))}
          />
        </div>
      )}
    </div>
  )
}

function Linea({ etiqueta, valor, chip, nota }: { etiqueta: string; valor: React.ReactNode; chip?: React.ReactNode; nota?: string }) {
  return <Renglon titulo={valor} detalle={[etiqueta, nota].filter(Boolean).join(' · ')} derecha={chip} />
}
