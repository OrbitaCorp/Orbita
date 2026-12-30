import { useState } from 'react'
import { ExternalLink, Play, Plus } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import type { IgPublicacionDeLaCuenta } from '@/lib/platform/api'
import type { InstagramPublicacion, InstagramPublicacionComentada } from '@/lib/api'
import { haceCuanto, numero, resumir, variacion } from '@/modules/ventas/panel/difusion/formato'
import { Card, Chip, Empty, Loader, dateTime, btnGhost, btnGhostSm, btnPrimary, inputStyle } from './ui'
import { Cifras, ErrorConReintento, Miniatura, Numero, motivoDe, sinFoto, useCarga } from './contenidoUi'
import { NuevaPublicacion } from './NuevaPublicacion'

// El contenido de la cuenta de Instagram de la empresa (@orbita.site) dentro de Marketing → Instagram: lo ya publicado
// con sus números, los comentarios y las estadísticas, y subir publicaciones nuevas. Lo sirve el mismo código que
// Difusión en el panel de un negocio, ya atado al negocio de la empresa (apps/api/src/marketing/instagram-contenido.*).
// Todo es de superadmin: publicar y contestar sale con el nombre de la empresa y lo ven los seguidores.

type Aviso = (a: { variant: 'success' | 'error'; title: string; description?: string }) => void

// ─── Publicaciones ──────────────────────────────────────────────────────────

const ETIQUETA_TIPO: Record<IgPublicacionDeLaCuenta['tipo'], string> = { foto: 'Foto', video: 'Video', carrusel: 'Carrusel' }

const ESTADO_DE_ORBITA: Record<InstagramPublicacion['estado'], { texto: string; tono: 'green' | 'amber' | 'gray' | 'red' | 'blue' }> = {
  DRAFT: { texto: 'Borrador', tono: 'gray' },
  SCHEDULED: { texto: 'Programada', tono: 'blue' },
  PROCESSING: { texto: 'Procesando', tono: 'blue' },
  PUBLISHING: { texto: 'Publicando', tono: 'blue' },
  PUBLISHED: { texto: 'Publicada', tono: 'green' },
  FAILED: { texto: 'Falló', tono: 'red' },
}

export function InstagramPublicaciones({ puedePublicar, permisoDePublicar, setAviso }: { puedePublicar: boolean; permisoDePublicar: boolean; setAviso: Aviso }) {
  const cuenta = useCarga(() => platformApi.igPublicacionesDeLaCuenta(), [], 'No se pudieron cargar las publicaciones de la cuenta.')
  const orbita = useCarga(() => platformApi.igPublicacionesDeOrbita(), [], 'No se pudieron cargar las publicaciones subidas desde Órbita.')
  const [nueva, setNueva] = useState(false)

  const recargar = () => { cuenta.recargar(); orbita.recargar() }
  // Lo que todavía no salió: los borradores y programadas se pueden descartar, las que Instagram sigue procesando se pueden empujar.
  const pendientes = (orbita.data ?? []).filter((p) => p.estado !== 'PUBLISHED')

  async function descartar(p: InstagramPublicacion) {
    try {
      await platformApi.igDescartarPublicacion(p.id)
      orbita.recargar()
      setAviso({ variant: 'success', title: 'Publicación descartada' })
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo descartar', description: motivoDe(e, 'Probá de nuevo.') })
    }
  }

  return (
    <>
      <Card
        title="En la cuenta"
        action={(
          <span className="sa-varios">
            <button type="button" onClick={recargar} className="ds-hover" style={btnGhost}>Actualizar</button>
            {puedePublicar && permisoDePublicar && <button type="button" onClick={() => setNueva(true)} className="mk-nueva" style={btnPrimary}><Plus size={16} aria-hidden="true" />Nueva publicación</button>}
          </span>
        )}
      >
        {!permisoDePublicar && puedePublicar && (
          <p className="sa-nota" style={{ marginBottom: 16 }}>
            Para subir publicaciones hace falta el permiso de publicar: tocá «Renovar la conexión» y aceptá todos los permisos que pide Instagram.
          </p>
        )}
        {cuenta.cargando && !cuenta.data ? <Loader />
          : cuenta.error ? <ErrorConReintento msg={cuenta.error} onReintentar={cuenta.recargar} />
          : (cuenta.data ?? []).length === 0 ? <Empty text="La cuenta todavía no tiene publicaciones." />
          : (
            <div className="mk-posts">
              {(cuenta.data ?? []).map((p) => <TarjetaDeLaCuenta key={p.id} p={p} />)}
            </div>
          )}
      </Card>

      {(orbita.data?.length ?? 0) > 0 && (
        <Card title="Subidas desde Órbita">
          {orbita.error ? <ErrorConReintento msg={orbita.error} onReintentar={orbita.recargar} /> : (
            <div className="sa-renglones">
              {(orbita.data ?? []).map((p) => {
                const e = ESTADO_DE_ORBITA[p.estado]
                const sinSalir = pendientes.some((x) => x.id === p.id)
                return (
                  <div key={p.id} className="sa-renglon mk-renglon">
                    <div className="mk-miniatura mk-chica">{p.miniatura && <img key={p.miniatura} src={p.miniatura} alt="" onError={sinFoto} />}</div>
                    <div>
                      <b>{resumir(p.caption, 110) || 'Sin texto'}</b>
                      <small>
                        <Chip text={e.texto} tone={e.tono} dot />
                        {p.programadaPara && p.estado === 'SCHEDULED' && <> · {new Date(p.programadaPara).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</>}
                        {p.estado === 'PUBLISHED' && <> · {haceCuanto(p.createdAt)}</>}
                        {p.estado === 'FAILED' && p.error && <> · {p.error}</>}
                      </small>
                    </div>
                    {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="sa-link mk-ir">Ver<ExternalLink size={12} aria-hidden="true" /></a>}
                    {puedePublicar && sinSalir && (p.estado === 'DRAFT' || p.estado === 'SCHEDULED') && <button type="button" onClick={() => void descartar(p)} className="ds-hover" style={btnGhostSm}>Descartar</button>}
                  </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {nueva && (
        <NuevaPublicacion
          onClose={() => setNueva(false)}
          onListo={(mensaje) => { setNueva(false); setAviso({ variant: 'success', title: mensaje }); recargar() }}
        />
      )}
    </>
  )
}

function TarjetaDeLaCuenta({ p }: { p: IgPublicacionDeLaCuenta }) {
  return (
    <article className="mk-post">
      <Miniatura url={p.imagen}>
        <span>{p.tipo === 'video' && <Play size={10} fill="currentColor" aria-hidden="true" />}{p.reel ? 'Reel' : ETIQUETA_TIPO[p.tipo]}</span>
      </Miniatura>
      <p>{resumir(p.texto, 90) || 'Sin texto'}</p>
      <Cifras items={[
        { etiqueta: 'me gusta', valor: numero(p.likes) },
        { etiqueta: 'comentarios', valor: numero(p.comentarios) },
        ...(p.vistas !== null ? [{ etiqueta: 'vistas', valor: numero(p.vistas) }] : []),
        ...(p.alcance !== null ? [{ etiqueta: 'alcance', valor: numero(p.alcance) }] : []),
        ...(p.guardados !== null ? [{ etiqueta: 'guardados', valor: numero(p.guardados) }] : []),
        ...(p.compartidos !== null ? [{ etiqueta: 'compartidos', valor: numero(p.compartidos) }] : []),
      ]} />
      <div className="mk-post-pie">
        <span>{haceCuanto(p.fecha)}</span>
        {p.enlace && <a href={p.enlace} target="_blank" rel="noreferrer" className="sa-link mk-ir">Ver<ExternalLink size={12} aria-hidden="true" /></a>}
      </div>
    </article>
  )
}

// ─── Comentarios ────────────────────────────────────────────────────────────

export function InstagramComentarios({ puedePublicar, setAviso }: { puedePublicar: boolean; setAviso: Aviso }) {
  const { data, error, cargando, recargar, setData } = useCarga(() => platformApi.igComentarios(), [], 'No se pudieron cargar los comentarios.')
  const [respondiendo, setRespondiendo] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)

  const cambiarOculto = (id: string, oculto: boolean) =>
    setData((d) => d && { ...d, publicaciones: d.publicaciones.map((p) => ({ ...p, comentarios: p.comentarios.map((c) => (c.id === id ? { ...c, oculto } : c)) })) })

  async function ocultar(id: string, oculto: boolean) {
    try {
      await platformApi.igOcultarComentario(id, oculto)
      cambiarOculto(id, oculto)
    } catch (e) {
      setAviso({ variant: 'error', title: oculto ? 'No se pudo ocultar' : 'No se pudo mostrar', description: motivoDe(e, 'Probá de nuevo.') })
    }
  }

  async function responder(id: string) {
    const t = texto.trim()
    if (!t) return
    setEnviando(true)
    try {
      await platformApi.igResponderComentario(id, t)
      setRespondiendo(null)
      setTexto('')
      setAviso({ variant: 'success', title: 'Respuesta publicada' })
      recargar()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo responder', description: motivoDe(e, 'Probá de nuevo.') })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card
      title="Comentarios"
      subtitle="De las últimas publicaciones que tienen alguno"
      action={<button type="button" onClick={recargar} className="ds-hover" style={btnGhostSm}>Actualizar</button>}
    >
      {cargando && !data ? <Loader />
        : error ? <ErrorConReintento msg={error} onReintentar={recargar} />
        : (data?.publicaciones ?? []).length === 0 ? <Empty text="Todavía no hay comentarios en las últimas publicaciones." />
        : (
          <div className="mk-comentadas">
            {(data?.publicaciones ?? []).map((p: InstagramPublicacionComentada) => (
              <div key={p.id}>
                <div className="sa-renglon mk-renglon">
                  <div className="mk-miniatura mk-chica">{p.imagen && <img key={p.imagen} src={p.imagen} alt="" onError={sinFoto} />}</div>
                  <div>
                    <b>{resumir(p.texto, 80) || 'Publicación sin texto'}</b>
                    <small>{p.totalComentarios} {p.totalComentarios === 1 ? 'comentario' : 'comentarios'} · {haceCuanto(p.fecha)}</small>
                  </div>
                  {p.enlace && <a href={p.enlace} target="_blank" rel="noreferrer" className="mk-icono" aria-label="Abrir en Instagram"><ExternalLink size={16} /></a>}
                </div>
                <div className="mk-comentarios">
                  {p.comentarios.map((c) => (
                    <div key={c.id} data-oculto={c.oculto ? '' : undefined}>
                      <p><b>{c.usuario}</b> {c.texto}</p>
                      <div className="mk-comentario-pie">
                        <span>{haceCuanto(c.fecha)}</span>
                        {c.likes > 0 && <span>{c.likes} me gusta</span>}
                        {c.oculto && <Chip text="Oculto" tone="gray" />}
                        {puedePublicar && (
                          <>
                            <button type="button" onClick={() => { setRespondiendo(respondiendo === c.id ? null : c.id); setTexto('') }} className="mk-texto">Responder</button>
                            <button type="button" onClick={() => void ocultar(c.id, !c.oculto)} className="mk-texto">{c.oculto ? 'Mostrar' : 'Ocultar'}</button>
                          </>
                        )}
                      </div>
                      {c.respuestas.map((r) => <p key={r.id} className="mk-respuesta"><b>{r.usuario}</b> {r.texto}</p>)}
                      {respondiendo === c.id && (
                        <div className="mk-contestar">
                          <input
                            value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2200} autoFocus disabled={enviando}
                            placeholder={`Responder a ${c.usuario}…`} aria-label={`Responder a ${c.usuario}`}
                            onKeyDown={(e) => { if (e.key === 'Enter') void responder(c.id) }}
                            className="ds-field" style={{ ...inputStyle, flex: '1 1 220px', minWidth: 0 }}
                          />
                          <button type="button" onClick={() => void responder(c.id)} disabled={enviando || !texto.trim()} style={btnPrimary}>
                            {enviando ? 'Enviando…' : 'Responder'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      {!puedePublicar && <p className="sa-nota sa-separada">Responder y ocultar comentarios es solo de super administradores.</p>}
    </Card>
  )
}

// ─── Estadísticas ───────────────────────────────────────────────────────────

const METRICAS: { clave: 'alcance' | 'visualizaciones' | 'interacciones' | 'cuentasInteractuaron' | 'visitasAlPerfil'; etiqueta: string; ayuda: string }[] = [
  { clave: 'alcance', etiqueta: 'Alcance', ayuda: 'Cuentas distintas que vieron tu contenido.' },
  { clave: 'visualizaciones', etiqueta: 'Visualizaciones', ayuda: 'Veces que se vio tu contenido.' },
  { clave: 'interacciones', etiqueta: 'Interacciones', ayuda: 'Me gusta, comentarios, guardados y compartidos.' },
  { clave: 'cuentasInteractuaron', etiqueta: 'Cuentas que interactuaron', ayuda: 'Cuentas distintas que interactuaron con tu contenido.' },
  { clave: 'visitasAlPerfil', etiqueta: 'Visitas al perfil', ayuda: 'Veces que se visitó el perfil.' },
]

export function InstagramEstadisticas() {
  const [dias, setDias] = useState<7 | 28>(7)
  const { data, error, cargando, recargar } = useCarga(() => platformApi.igEstadisticas(dias), [dias], 'No se pudieron cargar las estadísticas.')
  const rendimiento = useCarga(() => platformApi.igRendimiento(), [], 'No se pudo calcular el rendimiento.')
  // Manda el alcance; si Instagram todavía no lo da, los seguidores.
  const sinAlcance = typeof data?.metricas.alcance !== 'number'
  const seguidores = data && <Numero principal={sinAlcance} etiqueta="Seguidores" valor={numero(data.cuenta.seguidores)} />

  return (
    <>
      <Card
        title="Estadísticas de la cuenta"
        subtitle={data ? `Del ${new Date(data.desde).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} al ${new Date(data.hasta).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}` : undefined}
        action={(
          <span className="sa-segmentos">
            {([7, 28] as const).map((d) => (
              <button key={d} type="button" aria-pressed={dias === d} onClick={() => setDias(d)}>{d} días</button>
            ))}
          </span>
        )}
        noPad
      >
        {cargando && !data ? <Loader />
          : error ? <div className="mk-con-aire"><ErrorConReintento msg={error} onReintentar={recargar} /></div>
          : data && (
            <>
              <div className="mk-numeros">
                {sinAlcance && seguidores}
                {METRICAS.map((m) => (
                  <Numero key={m.clave} principal={m.clave === 'alcance' && !sinAlcance} etiqueta={m.etiqueta} ayuda={m.ayuda} valor={numero(data.metricas[m.clave])} cambio={variacion(data.metricas[m.clave], data.anterior?.[m.clave])} />
                ))}
                {!sinAlcance && seguidores}
                <Numero etiqueta="Publicaciones" valor={numero(data.cuenta.publicaciones)} />
              </div>
              <p className="sa-nota mk-con-aire">
                Un «—» es un número que Instagram todavía no tiene (los datos demoran, y las cuentas con pocos seguidores tienen menos).
              </p>
            </>
          )}
      </Card>

      {data && data.destacadas.length > 0 && (
        <Card title="Lo que mejor funcionó" subtitle={`Las publicaciones con más interacción de los últimos ${dias} días`}>
          <div className="mk-posts">
            {data.destacadas.map((d) => (
              <article key={d.id} className="mk-post">
                <Miniatura url={d.imagen} />
                <p>{resumir(d.texto, 80) || 'Sin texto'}</p>
                <Cifras items={[{ etiqueta: 'me gusta', valor: numero(d.likes) }, { etiqueta: 'comentarios', valor: numero(d.comentarios) }]} />
                {d.enlace && <div className="mk-post-pie"><a href={d.enlace} target="_blank" rel="noreferrer" className="sa-link">Ver en Instagram</a></div>}
              </article>
            ))}
          </div>
        </Card>
      )}

      <Card title="Qué publicar y cuándo" subtitle="Según las últimas 50 publicaciones de la cuenta" noPad>
        {rendimiento.cargando && !rendimiento.data ? <Loader />
          : rendimiento.error ? <div className="mk-con-aire"><ErrorConReintento msg={rendimiento.error} onReintentar={rendimiento.recargar} /></div>
          : rendimiento.data && !rendimiento.data.suficiente ? <Empty text="Todavía hay pocas publicaciones para sacar conclusiones." />
          : rendimiento.data && (
            <>
              <div className="mk-que-y-cuando">
                <p className="mk-momento"><span>Próximo buen momento para publicar</span> <b>{dateTime(rendimiento.data.proximoMomento)}</b></p>
                <div className="mk-numeros">
                  {rendimiento.data.tipos.map((t) => (
                    <Numero key={t.tipo} etiqueta={`${t.tipo[0].toUpperCase()}${t.tipo.slice(1)} · ${t.publicaciones}`} valor={numero(t.promedio)} ayuda="Interacciones promedio por publicación" />
                  ))}
                </div>
              </div>
              <p className="sa-nota mk-con-aire">Interacciones promedio (me gusta + comentarios) por tipo de publicación.</p>
            </>
          )}
      </Card>
    </>
  )
}

