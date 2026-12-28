import { ExternalLink } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import { haceCuanto, numero, resumir } from '@/modules/ventas/panel/difusion/formato'
import { Card, Empty, Loader, btnGhostSm } from './ui'
import { Cifras, ErrorConReintento, Miniatura, Numero, useCarga } from './contenidoUi'

// Los videos que ya están publicados en la cuenta de TikTok de la empresa y sus números (vistas, me gusta,
// comentarios, compartidos), más el total de la cuenta. TikTok pide un permiso por cada parte (`video.list` y
// `user.info.stats`): si la conexión no los tiene se explica qué activar en la app de TikTok y que hay que volver a
// conectar. Los comentarios de los videos NO se pueden leer ni contestar: TikTok no los da con esta API, solo la cantidad.

const PERMISO_DE: Record<string, string> = {
  'video.list': 'ver los videos de la cuenta',
  'user.info.stats': 'ver los seguidores y los totales de la cuenta',
}

const duracion = (seg: number) => (seg >= 60 ? `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')} min` : `${seg} s`)

export function TiktokContenido({ refrescar }: { refrescar: number }) {
  const { data, error, cargando, recargar } = useCarga(() => platformApi.tiktokContenido(), [refrescar], 'No se pudieron cargar los videos de la cuenta.')

  return (
    <Card
      title="Videos de la cuenta"
      action={<button type="button" onClick={recargar} className="ds-hover" style={btnGhostSm}>Actualizar</button>}
      noPad
    >
      {cargando && !data ? <Loader />
        : error ? <div className="mk-con-aire"><ErrorConReintento msg={error} onReintentar={recargar} /></div>
        : data && (
          <>
            {data.faltan.length > 0 && (
              <div className="mk-con-aire">
                <div role="status" className="sa-aviso" data-tono="amber">
                  <span>
                    A la conexión de TikTok le {data.faltan.length === 1 ? 'falta un permiso' : 'faltan permisos'}: {data.faltan.map((p) => `«${p}» (${PERMISO_DE[p] ?? p})`).join(' y ')}.
                    Hay que activarlos en la app de TikTok (developers.tiktok.com), sumarlos a <code>TIKTOK_SCOPES</code> en la API y volver a conectar la cuenta.
                  </span>
                </div>
              </div>
            )}

            {data.perfil && (
              <div className="mk-numeros">
                <Numero principal etiqueta="Seguidores" valor={numero(data.perfil.seguidores)} />
                <Numero etiqueta="Siguiendo" valor={numero(data.perfil.siguiendo)} />
                <Numero etiqueta="Me gusta recibidos" valor={numero(data.perfil.likes)} />
                <Numero etiqueta="Videos" valor={numero(data.perfil.videos)} />
              </div>
            )}

            {data.videos === null ? null
              : data.videos.length === 0 ? <Empty text="La cuenta todavía no tiene videos publicados." />
              : (
                <div className="mk-posts mk-con-aire">
                  {data.videos.map((v) => (
                    <article key={v.id} className="mk-post">
                      <Miniatura url={v.portada} alta><span data-abajo="">{duracion(v.duracionSeg)}</span></Miniatura>
                      <p>{resumir(v.titulo, 90) || 'Sin título'}</p>
                      <Cifras items={[
                        { etiqueta: 'vistas', valor: numero(v.vistas) },
                        { etiqueta: 'me gusta', valor: numero(v.likes) },
                        { etiqueta: 'comentarios', valor: numero(v.comentarios) },
                        { etiqueta: 'compartidos', valor: numero(v.compartidos) },
                      ]} />
                      <div className="mk-post-pie">
                        <span>{haceCuanto(v.fecha)}</span>
                        {v.enlace && <a href={v.enlace} target="_blank" rel="noreferrer" className="sa-link mk-ir">Ver<ExternalLink size={12} aria-hidden="true" /></a>}
                      </div>
                    </article>
                  ))}
                </div>
              )}

            <p className="sa-nota mk-con-aire">
              TikTok no deja leer ni contestar los comentarios de los videos desde acá: solo se ve cuántos tiene cada uno. Se atienden desde la app de TikTok.
            </p>
          </>
        )}
    </Card>
  )
}
